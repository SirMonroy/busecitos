import type { GrupoViajes, Horario, Linea, Meta, Parada, Servicio, Trayecto } from '../core/tipos.ts';
import { leerCsv, type Fila } from './csv.ts';

export const ARCHIVOS = [
  'routes.txt', 'stops.txt', 'trips.txt', 'stop_times.txt',
  'calendar.txt', 'calendar_dates.txt', 'feed_info.txt',
] as const;
export type Gtfs = Record<(typeof ARCHIVOS)[number], string>;

interface Cambio { de: string; a: string }
export interface Overrides {
  lineas: Record<string, Cambio>;
  paradas: Record<string, Cambio>;
  destinos: Record<string, string>;
}

const DIAS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function segundos(hora: string): number {
  const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!m) throw new Error(`Hora no válida: "${hora}"`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Devuelve la posición de cada elemento distinto, añadiéndolo a la lista la primera vez. */
function tabla<T>() {
  const lista: T[] = [];
  const posiciones = new Map<string, number>();
  const poner = (clave: string, crear: () => T): number => {
    let i = posiciones.get(clave);
    if (i === undefined) {
      i = lista.push(crear()) - 1;
      posiciones.set(clave, i);
    }
    return i;
  };
  return { lista, posiciones, poner };
}

export function convertir(gtfs: Gtfs, overrides: Overrides): { horario: Horario; meta: Meta; avisos: string[] } {
  const avisos: string[] = [];
  const corregir = (tipo: 'lineas' | 'paradas', id: string, original: string): string => {
    const cambio = overrides[tipo][id];
    if (!cambio) return original;
    if (cambio.de === original) return cambio.a;
    avisos.push(`overrides.json, ${tipo} ${id}: el original ahora es "${original}"; revisa la corrección`);
    return original;
  };
  const porId = (a: Fila, b: Fila, campo: string) => (a[campo]! < b[campo]! ? -1 : 1);

  const lineas = tabla<Linea>();
  for (const r of leerCsv(gtfs['routes.txt']).sort((a, b) => porId(a, b, 'route_id'))) {
    const id = r.route_id!;
    lineas.poner(id, () => ({
      id,
      nombre: r.route_short_name!,
      recorrido: corregir('lineas', id, r.route_long_name!),
      color: r.route_color!,
      texto: r.route_text_color!,
    }));
  }

  const paradas = tabla<Parada>();
  for (const s of leerCsv(gtfs['stops.txt']).sort((a, b) => porId(a, b, 'stop_id'))) {
    const id = s.stop_id!;
    const grados = (v: string) => Math.round(Number(v) * 1e5) / 1e5; // 5 decimales: 1 m
    paradas.poner(id, () => [id, corregir('paradas', id, s.stop_name!), grados(s.stop_lat!), grados(s.stop_lon!)]);
  }

  const servicios = tabla<Servicio>();
  for (const c of leerCsv(gtfs['calendar.txt'])) {
    servicios.poner(c.service_id!, () => ({
      dias: DIAS.map((d) => c[d]).join(''),
      desde: c.start_date!,
      hasta: c.end_date!,
      mas: [],
      menos: [],
    }));
  }
  for (const c of leerCsv(gtfs['calendar_dates.txt'])) {
    // GTFS permite servicios que solo existen como excepciones, sin fila en calendar.txt.
    const i = servicios.poner(c.service_id!, () => ({ dias: '0000000', desde: c.date!, hasta: c.date!, mas: [], menos: [] }));
    servicios.lista[i]![c.exception_type === '1' ? 'mas' : 'menos'].push(c.date!);
  }
  for (const s of servicios.lista) {
    s.mas.sort();
    s.menos.sort();
  }

  const pasos = new Map<string, Fila[]>();
  for (const p of leerCsv(gtfs['stop_times.txt'])) {
    const lista = pasos.get(p.trip_id!);
    if (lista) lista.push(p);
    else pasos.set(p.trip_id!, [p]);
  }

  const trayectos = tabla<Trayecto>();
  const perfiles = tabla<number[]>();
  const grupos = tabla<GrupoViajes>();
  let totalViajes = 0;

  for (const t of leerCsv(gtfs['trips.txt'])) {
    const id = t.trip_id!;
    const falla = (motivo: string): never => {
      throw new Error(`Viaje ${id}: ${motivo}`);
    };
    const prefijo = `${t.route_id}_${t.shape_id}_`;
    const numero = id.slice(prefijo.length);
    // El tiempo real identifica los viajes así; si cambia el formato, hay que enterarse.
    if (!id.startsWith(prefijo) || !/^(0|[1-9]\d*)$/.test(numero)) falla('trip_id con un formato nuevo');

    const lista = (pasos.get(id) ?? falla('sin paradas')).sort((a, b) => Number(a.stop_sequence) - Number(b.stop_sequence));
    if (lista.length < 2) falla('con menos de dos paradas');
    const horas = lista.map((p) => {
      if (p.arrival_time !== p.departure_time) falla('espera en una parada; el formato compacto no lo admite');
      return segundos(p.departure_time!);
    });
    const saltos = horas.slice(1).map((h, i) => h - horas[i]!);
    if (saltos.some((s) => s < 0)) falla('las horas retroceden');

    const secuencia = lista.map((p) => paradas.posiciones.get(p.stop_id!) ?? falla(`parada desconocida ${p.stop_id}`));
    const linea = lineas.posiciones.get(t.route_id!) ?? falla(`línea desconocida ${t.route_id}`);
    const servicio = servicios.posiciones.get(t.service_id!) ?? falla(`servicio desconocido ${t.service_id}`);
    const destino = overrides.destinos[t.trip_headsign!] ?? t.trip_headsign!;

    // El destino y las paradas van en la clave por si un trayecto dejara de tener solo uno.
    const trayecto = trayectos.poner([t.route_id, t.shape_id, destino, ...secuencia].join(), () => ({
      id: t.shape_id!, linea, sentido: Number(t.direction_id), destino, paradas: secuencia,
    }));
    const perfil = perfiles.poner(saltos.join(), () => saltos);
    const grupo = grupos.poner([trayecto, perfil, servicio].join(), () => ({ trayecto, perfil, servicio, salidas: [], numeros: [] }));
    grupos.lista[grupo]!.salidas.push(horas[0]!);
    grupos.lista[grupo]!.numeros.push(Number(numero));
    totalViajes++;
  }

  for (const g of grupos.lista) {
    const orden = g.salidas.map((s, i) => [s, g.numeros[i]!] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    g.salidas = orden.map((o) => o[0]);
    g.numeros = orden.map((o) => o[1]);
  }

  const info = leerCsv(gtfs['feed_info.txt'])[0];
  if (!info) throw new Error('feed_info.txt vacío');
  const comun = {
    formato: 1 as const,
    version: info.feed_version!,
    desde: info.feed_start_date!,
    hasta: info.feed_end_date!,
  };
  return {
    horario: {
      ...comun,
      lineas: lineas.lista,
      paradas: paradas.lista,
      trayectos: trayectos.lista,
      perfiles: perfiles.lista,
      servicios: servicios.lista,
      viajes: grupos.lista,
    },
    meta: { ...comun, lineas: lineas.lista.length, paradas: paradas.lista.length, viajes: totalViajes },
    avisos,
  };
}

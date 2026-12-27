import { aInstante, diaSemana, enMadrid, sumarDias } from './fechas.ts';
import type { GrupoViajes, Horario, Linea } from './tipos.ts';

/** Un bus pasando por una parada, según el horario. */
export interface Paso {
  hora: number; // segundos Unix
  salida: number; // cuándo sale el viaje de su cabecera
  linea: Linea;
  destino: string;
  viaje: string; // trip_id, para casarlo con el tiempo real
  fecha: string; // día de servicio
  final: boolean; // última parada: el bus llega, pero ya no se puede coger
}

interface PasoPosible {
  grupo: GrupoViajes;
  retraso: number; // segundos desde la salida del viaje hasta esta parada
  final: boolean;
}

export interface Indice {
  horario: Horario;
  porParada: Map<string, PasoPosible[]>;
  calculados: Map<string, Paso[]>; // pasosDelDia ya hechos: la app los pide cada pocos segundos
}

/** Posiciones de los servicios que circulan ese día. */
export function serviciosActivos(horario: Horario, fecha: string): Set<number> {
  const dia = diaSemana(fecha);
  const activos = new Set<number>();
  horario.servicios.forEach((s, i) => {
    const normal = s.dias[dia] === '1' && s.desde <= fecha && fecha <= s.hasta;
    if ((normal && !s.menos.includes(fecha)) || s.mas.includes(fecha)) activos.add(i);
  });
  return activos;
}

/** Prepara las búsquedas por parada. Se hace una vez al cargar el horario. */
export function crearIndice(horario: Horario): Indice {
  const porParada: Indice['porParada'] = new Map(horario.paradas.map(([id]) => [id, []]));
  for (const grupo of horario.viajes) {
    const { paradas } = horario.trayectos[grupo.trayecto]!;
    const saltos = horario.perfiles[grupo.perfil]!;
    let retraso = 0;
    paradas.forEach((p, i) => {
      if (i > 0) retraso += saltos[i - 1]!;
      porParada.get(horario.paradas[p]![0])!.push({ grupo, retraso, final: i === paradas.length - 1 });
    });
  }
  return { horario, porParada, calculados: new Map() };
}

/** Todos los pasos por una parada en un día de servicio, en orden. */
export function pasosDelDia({ horario, porParada, calculados }: Indice, stopId: string, fecha: string): Paso[] {
  const clave = `${stopId} ${fecha}`;
  const hecho = calculados.get(clave);
  if (hecho) return hecho;
  const activos = serviciosActivos(horario, fecha);
  const pasos: Paso[] = [];
  for (const { grupo, retraso, final } of porParada.get(stopId) ?? []) {
    if (!activos.has(grupo.servicio)) continue;
    const trayecto = horario.trayectos[grupo.trayecto]!;
    const linea = horario.lineas[trayecto.linea]!;
    grupo.salidas.forEach((salida, i) => {
      pasos.push({
        hora: aInstante(fecha, salida + retraso),
        salida: aInstante(fecha, salida),
        linea,
        destino: trayecto.destino,
        viaje: `${linea.id}_${trayecto.id}_${grupo.numeros[i]}`,
        fecha,
        final,
      });
    });
  }
  pasos.sort((a, b) => a.hora - b.hora || (a.viaje < b.viaje ? -1 : 1));
  calculados.set(clave, pasos);
  return pasos;
}

/** Próximos buses que se pueden coger. Si hoy no quedan, sigue con los días siguientes. */
export function proximasSalidas(indice: Indice, stopId: string, ahora: number, maximo = 10, dias = 7): Paso[] {
  const hoy = enMadrid(ahora).fecha;
  const salidas: Paso[] = [];
  // Empieza ayer por si algún viaje de ayer pasa de las 24:00.
  for (let i = -1; i <= dias; i++) {
    const fecha = sumarDias(hoy, i);
    const ultima = salidas[maximo - 1];
    if (ultima && ultima.hora < aInstante(fecha, 0)) break; // los días que faltan ya no pueden colarse antes
    salidas.push(...pasosDelDia(indice, stopId, fecha).filter((p) => !p.final && p.hora >= ahora));
    salidas.sort((a, b) => a.hora - b.hora);
  }
  return salidas.slice(0, maximo);
}

/** Líneas que se pueden coger en una parada, en el orden del horario. */
export function lineasDeParada({ horario, porParada }: Indice, stopId: string): Linea[] {
  const lineas = new Set((porParada.get(stopId) ?? []).filter((p) => !p.final).map((p) => horario.trayectos[p.grupo.trayecto]!.linea));
  return [...lineas].sort((a, b) => a - b).map((i) => horario.lineas[i]!);
}

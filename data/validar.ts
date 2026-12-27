import type { Horario, Meta } from '../core/tipos.ts';
import { serviciosActivos } from '../core/horario.ts';
import { sumarDias } from '../core/fechas.ts';

const ZONA = { latMin: 42.8, latMax: 43.0, lonMin: -8.65, lonMax: -8.38 }; // la red, con algo de margen
const PERDIDA_MAXIMA = 0.2; // de viajes o de paradas en toda la red
const PERDIDA_LINEA = 0.5; // de viajes en una sola línea
const DIAS_REVISADOS = 7;

export interface Publicado {
  horario: Horario;
  meta: Meta;
}

function viajesPorLinea(h: Horario): Map<string, number> {
  const total = new Map(h.lineas.map((l) => [l.nombre, 0]));
  for (const g of h.viajes) {
    const { nombre } = h.lineas[h.trayectos[g.trayecto]!.linea]!;
    total.set(nombre, total.get(nombre)! + g.salidas.length);
  }
  return total;
}

/** Lo que ha menguado demasiado para darlo por bueno sin que lo mire nadie. */
function perdidas(horario: Horario, meta: Meta, anterior: Publicado): string[] {
  const errores: string[] = [];
  for (const campo of ['viajes', 'paradas'] as const) {
    if (meta[campo] < anterior.meta[campo] * (1 - PERDIDA_MAXIMA)) errores.push(`Faltan ${campo}: de ${anterior.meta[campo]} a ${meta[campo]}`);
  }
  const ahora = viajesPorLinea(horario);
  for (const [linea, antes] of viajesPorLinea(anterior.horario)) {
    const quedan = ahora.get(linea) ?? 0;
    if (antes && !quedan) errores.push(`Desaparece la línea ${linea}`);
    else if (quedan < antes * (1 - PERDIDA_LINEA)) errores.push(`La línea ${linea} pierde demasiados viajes: de ${antes} a ${quedan}`);
  }
  return errores;
}

/** Motivos para no publicar un horario nuevo. Lista vacía: se puede publicar. "aceptar": una persona ya ha visto el cambio. */
export function validar(horario: Horario, meta: Meta, anterior: Publicado | null, hoy: string, aceptar = false): string[] {
  const errores: string[] = [];
  if (!meta.lineas || !meta.paradas || !meta.viajes) {
    return [`Horario vacío: ${meta.lineas} líneas, ${meta.paradas} paradas y ${meta.viajes} viajes`];
  }
  for (const campo of ['desde', 'hasta'] as const) {
    if (!/^\d{8}$/.test(meta[campo])) errores.push(`Fecha "${campo}" no válida: "${meta[campo]}"`);
  }
  if (errores.length) return errores;

  if (meta.hasta < hoy) errores.push(`Horario caducado: terminó el ${meta.hasta}`);
  else {
    // Mirar los próximos días detecta un calendario roto aunque el total de viajes parezca normal.
    const sinServicio: string[] = [];
    for (let i = 0; i < DIAS_REVISADOS; i++) {
      const fecha = sumarDias(hoy, i);
      const activos = serviciosActivos(horario, fecha);
      if (fecha <= meta.hasta && !horario.viajes.some((g) => activos.has(g.servicio))) sinServicio.push(fecha);
    }
    if (sinServicio.length) errores.push(`Días sin ningún viaje: ${sinServicio.join(', ')}`);
  }

  if (anterior && !aceptar) errores.push(...perdidas(horario, meta, anterior));
  const fuera = horario.paradas.filter(([, , lat, lon]) =>
    !(lat >= ZONA.latMin && lat <= ZONA.latMax && lon >= ZONA.lonMin && lon <= ZONA.lonMax));
  if (fuera.length) errores.push(`Paradas fuera de la zona: ${fuera.map((p) => p[0]).join(', ')}`);
  return errores;
}

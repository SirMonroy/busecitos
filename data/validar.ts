import type { Horario, Meta } from '../core/tipos.ts';
import { serviciosActivos } from '../core/horario.ts';
import { sumarDias } from '../core/fechas.ts';

const ZONA = { latMin: 42.8, latMax: 43.0, lonMin: -8.65, lonMax: -8.38 }; // la red, con algo de margen
const PERDIDA_MAXIMA = 0.2;
const DIAS_REVISADOS = 7;

/** Motivos para no publicar un horario nuevo. Lista vacía: se puede publicar. */
export function validar(horario: Horario, meta: Meta, anterior: Meta | null, hoy: string): string[] {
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

  if (anterior && meta.viajes < anterior.viajes * (1 - PERDIDA_MAXIMA)) {
    errores.push(`Pierde demasiados viajes: de ${anterior.viajes} a ${meta.viajes}`);
  }
  const fuera = horario.paradas.filter(([, , lat, lon]) =>
    !(lat >= ZONA.latMin && lat <= ZONA.latMax && lon >= ZONA.lonMin && lon <= ZONA.lonMax));
  if (fuera.length) errores.push(`Paradas fuera de la zona: ${fuera.map((p) => p[0]).join(', ')}`);
  return errores;
}

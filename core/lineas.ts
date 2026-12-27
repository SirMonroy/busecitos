import { serviciosActivos } from './horario.ts';
import type { Horario, Linea, Parada } from './tipos.ts';

/** Un trayecto de una línea y a qué horas sale de su primera parada en un día. */
export interface SalidasTrayecto {
  id: string;
  destino: string;
  paradas: Parada[];
  salidas: number[]; // segundos desde las 0:00, en orden y sin repetir
}

export const lineaDe = (horario: Horario, id: string): Linea | undefined => horario.lineas.find((l) => l.id === id);

/** Los trayectos de una línea que circulan ese día. Vacío si la línea no sale. */
export function salidasDeLinea(horario: Horario, idLinea: string, fecha: string): SalidasTrayecto[] {
  const activos = serviciosActivos(horario, fecha);
  const porTrayecto = new Map<number, Set<number>>();
  for (const { trayecto, servicio, salidas } of horario.viajes) {
    if (!activos.has(servicio) || horario.lineas[horario.trayectos[trayecto]!.linea]!.id !== idLinea) continue;
    const horas = porTrayecto.get(trayecto) ?? new Set();
    salidas.forEach((s) => horas.add(s));
    porTrayecto.set(trayecto, horas);
  }
  return [...porTrayecto]
    .map(([i, horas]) => ({ ...horario.trayectos[i]!, horas }))
    .sort((a, b) => a.sentido - b.sentido || b.horas.size - a.horas.size)
    .map(({ id, destino, paradas, horas }) => ({
      id,
      destino,
      paradas: paradas.map((p) => horario.paradas[p]!),
      salidas: [...horas].sort((a, b) => a - b),
    }));
}

/** Cada cuántos minutos sale, solo si es siempre igual: "cada 30 min" tiene que ser verdad todo el día. */
export function frecuenciaDe(salidas: number[]): number | null {
  if (salidas.length < 4) return null;
  const saltos = new Set(salidas.slice(1).map((s, i) => s - salidas[i]!));
  const [salto] = saltos;
  return saltos.size === 1 && salto! % 60 === 0 ? salto! / 60 : null;
}

import { aInstante } from './fechas.ts';
import type { Indice } from './horario.ts';
import type { Linea, Parada } from './tipos.ts';

/** Todas las paradas de un viaje concreto, con su hora según el horario. */
export interface Recorrido {
  linea: Linea;
  destino: string;
  paradas: { parada: Parada; hora: number }[]; // hora en segundos Unix
  aqui: number; // posición de la parada desde la que se mira
}

/**
 * Recorrido del bus que pasa por una parada. "clave" es la de Proximo: día, viaje y hora del horario en esa parada.
 * La hora hace falta porque un bus circular pasa dos veces por el mismo sitio. Devuelve null si el viaje no está
 * en el horario, que puede pasar si la fuente lo ha cambiado hoy.
 */
export function recorridoDe({ horario }: Indice, clave: string, stopId: string): Recorrido | null {
  const partes = /^(\d{8})_(\w+)_(\w+)_(\d+)_(\d+)$/.exec(clave);
  if (!partes) return null;
  const [, fecha, idLinea, idTrayecto, numero, hora] = partes as unknown as [string, string, string, string, string, string];
  for (const grupo of horario.viajes) {
    const trayecto = horario.trayectos[grupo.trayecto]!;
    const linea = horario.lineas[trayecto.linea]!;
    if (trayecto.id !== idTrayecto || linea.id !== idLinea) continue;
    const viaje = grupo.numeros.indexOf(Number(numero));
    if (viaje < 0) continue;
    let segundos = grupo.salidas[viaje]!;
    const saltos = horario.perfiles[grupo.perfil]!;
    const paradas = trayecto.paradas.map((p, i) => {
      if (i > 0) segundos += saltos[i - 1]!;
      return { parada: horario.paradas[p]!, hora: aInstante(fecha, segundos) };
    });
    const aqui = paradas.findIndex((p) => p.parada[0] === stopId && p.hora === Number(hora));
    if (aqui >= 0) return { linea, destino: trayecto.destino, paradas, aqui };
  }
  return null;
}

/**
 * Posición de la próxima parada del bus, calculada con las horas del horario más su retraso: es aproximada.
 * null si aún no ha salido de la cabecera. Si ya ha terminado, el número de paradas.
 */
export function proximaParada({ paradas }: Recorrido, retraso: number, ahora: number): number | null {
  if (ahora < paradas[0]!.hora + retraso) return null;
  const i = paradas.findIndex((p) => p.hora + retraso >= ahora);
  return i < 0 ? paradas.length : i;
}

import type { Horario, Parada } from './tipos.ts';

/** Minúsculas y sin tildes: "Fontiñas" y "fontinas" son lo mismo. */
export const simplificar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Paradas cuyo nombre o código contiene todas las palabras. Primero las que mejor encajan. */
export function buscarParadas(horario: Horario, texto: string, maximo = 30): Parada[] {
  const palabras = simplificar(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!palabras.length) return [];
  const encontradas: [number, Parada][] = [];
  for (const parada of horario.paradas) {
    const nombre = simplificar(parada[1]);
    if (!palabras.every((p) => nombre.includes(p) || parada[0].includes(p))) continue;
    const puntos =
      (Number(parada[0]) === Number(palabras[0]) ? 0 : 4) + // el código, con o sin ceros delante
      (nombre.startsWith(palabras[0]!) ? 0 : 2) +
      (palabras.every((p) => ` ${nombre}`.search(new RegExp(`[^\\p{L}\\p{N}]${p}`, 'u')) >= 0) ? 0 : 1); // principio de palabra
    encontradas.push([puntos, parada]);
  }
  return encontradas
    .sort((a, b) => a[0] - b[0] || a[1][1].localeCompare(b[1][1], 'es', { numeric: true }) || (a[1][0] < b[1][0] ? -1 : 1))
    .slice(0, maximo)
    .map(([, p]) => p);
}

/** Metros en línea recta. A la escala de una ciudad basta con tratar la Tierra como plana. */
export function metros(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const grado = 111_195;
  return Math.hypot((lat2 - lat1) * grado, (lon2 - lon1) * grado * Math.cos((lat1 * Math.PI) / 180));
}

export interface Cercana {
  parada: Parada;
  distancia: number;
}

export function paradasCercanas(horario: Horario, lat: number, lon: number, maximo = 5, radio = 1000): Cercana[] {
  return horario.paradas
    .map((parada) => ({ parada, distancia: metros(lat, lon, parada[2], parada[3]) }))
    .filter((c) => c.distancia <= radio)
    .sort((a, b) => a.distancia - b.distancia)
    .slice(0, maximo);
}

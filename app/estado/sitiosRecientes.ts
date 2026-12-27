import type { Punto } from '../../core/planificador.ts';
import { crearAlmacen } from './almacen.ts';

export interface Reciente {
  nombre: string;
  punto: Punto;
}

const MAXIMO = 5;

const esReciente = (x: unknown): x is Reciente => {
  const { nombre, punto } = (x ?? {}) as { nombre?: unknown; punto?: { lat?: unknown; lon?: unknown } };
  return typeof nombre === 'string' && Number.isFinite(punto?.lat) && Number.isFinite(punto?.lon);
};

/** Últimos sitios elegidos en "Ir a", el más nuevo primero. Solo en este móvil. */
export const recientes = crearAlmacen<Reciente[]>('sitios-recientes', [], (x): x is Reciente[] => Array.isArray(x) && x.every(esReciente));

export const recordar = (nuevo: Reciente): void =>
  recientes.poner([nuevo, ...recientes.leer().filter((r) => r.nombre !== nuevo.nombre)].slice(0, MAXIMO));

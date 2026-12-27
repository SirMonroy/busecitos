import { crearAlmacen } from './almacen.ts';

const MAXIMO = 5;

/** Códigos de las últimas paradas abiertas desde el buscador, la más nueva primero. No salen del móvil. */
export const recientes = crearAlmacen<string[]>('recientes', [], (x): x is string[] => Array.isArray(x) && x.every((id) => typeof id === 'string'));

export const apuntarReciente = (stopId: string): void => recientes.poner([stopId, ...recientes.leer().filter((id) => id !== stopId)].slice(0, MAXIMO));

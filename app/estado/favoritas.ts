import { crearAlmacen } from './almacen.ts';

/** Códigos de parada, en el orden en que se añadieron. */
export const favoritas = crearAlmacen<string[]>('favoritas', [], (x): x is string[] => Array.isArray(x) && x.every((id) => typeof id === 'string'));

export function cambiarFavorita(stopId: string): void {
  const lista = favoritas.leer();
  const quitar = lista.includes(stopId);
  favoritas.poner(quitar ? lista.filter((id) => id !== stopId) : [...lista, stopId]);
  // Pide al navegador que no borre estos datos si al móvil le falta espacio.
  if (!quitar) navigator.storage?.persist?.().catch(() => {});
}

import { useMemo } from 'react';
import { esIcono, type IdIcono } from '../dibujo/emblemas.ts';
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

export const LARGO_NOMBRE = 30; // lo que cabe en una línea del cartel

const sonTextos = (x: unknown): x is Record<string, string> =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every((n) => typeof n === 'string');

/**
 * Los nombres puestos por la persona, por código de parada. Van aparte de la lista para no tocar las favoritas ya
 * guardadas. Al quitar una favorita su nombre se queda, por si ha sido sin querer.
 */
const nombres = crearAlmacen<Record<string, string>>('nombres', {}, sonTextos);

/** Tal como se está escribiendo. Vacío: vuelve a salir el nombre oficial. */
export function ponerNombre(stopId: string, nombre: string): void {
  const { [stopId]: _, ...resto } = nombres.leer();
  nombres.poner(nombre ? { ...resto, [stopId]: nombre } : resto);
}

/** El nombre propio de cada favorita que lo tenga. */
export const usarNombres = nombres.usar;

/** El icono elegido para el mapa, por código de parada. Al quitar la favorita se queda guardado, como el nombre. */
const iconos = crearAlmacen<Record<string, string>>('iconos', {}, sonTextos);

/** null: sin icono, un punto como las demás. */
export function ponerIcono(stopId: string, icono: IdIcono | null): void {
  const { [stopId]: _, ...resto } = iconos.leer();
  iconos.poner(icono ? { ...resto, [stopId]: icono } : resto);
}

/** El icono de cada favorita que lo tenga. */
export function usarIconos(): Record<string, IdIcono> {
  const todos = iconos.usar();
  const lista = favoritas.usar();
  return useMemo(
    () => Object.fromEntries(lista.map((id) => [id, todos[id]] as const).filter((par): par is readonly [string, IdIcono] => esIcono(par[1]))),
    [todos, lista],
  );
}

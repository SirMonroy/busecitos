import { useSyncExternalStore } from 'react';

// Las direcciones van detrás de "#" (/#/parada/000599): funcionan sin conexión y sin configurar el servidor.
export type Ruta = { pantalla: 'paradas'; parada: string | null } | { pantalla: 'mas' };

/** De dónde sale el cartel al abrir una parada: el sitio de la pantalla que se ha tocado. */
export interface Origen {
  tipo: 'cartel' | 'fila';
  arriba: number; // px desde el borde de la pantalla
  alto: number;
}

let origen: Origen | null = null;

const leer = () => location.hash;
const suscribir = (f: () => void) => {
  addEventListener('hashchange', f);
  return () => removeEventListener('hashchange', f);
};

export function leerRuta(hash: string): Ruta {
  if (hash === '#/mas') return { pantalla: 'mas' };
  return { pantalla: 'paradas', parada: /^#\/parada\/(\w+)$/.exec(hash)?.[1] ?? null };
}

export const usarRuta = (): Ruta => leerRuta(useSyncExternalStore(suscribir, leer));

export const enlaceParada = (stopId: string) => `#/parada/${stopId}`;

export function abrirParada(stopId: string, elemento?: Element, tipo: Origen['tipo'] = 'fila'): void {
  const caja = elemento?.getBoundingClientRect();
  origen = caja ? { tipo, arriba: caja.top, alto: caja.height } : null;
  location.hash = enlaceParada(stopId);
  history.replaceState({ desdeLaApp: true }, ''); // así "volver" sabe que detrás hay una pantalla nuestra
}

export const origenDeParada = () => origen;

export function volver(): void {
  if ((history.state as { desdeLaApp?: boolean } | null)?.desdeLaApp) history.back();
  else location.replace('#/'); // se entró directamente por un enlace
}

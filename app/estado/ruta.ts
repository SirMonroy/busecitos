import { useSyncExternalStore } from 'react';

// Las direcciones van detrás de "#" (/#/parada/000599): funcionan sin conexión y sin configurar el servidor.
export type Pantalla = 'paradas' | 'favoritas' | 'mas';
/** La parada se abre encima de la pantalla desde la que se ha tocado, y al cerrarla se vuelve a ella. */
export interface Ruta {
  pantalla: Pantalla;
  parada: string | null;
}

/** Lo que se apunta en el historial al abrir una parada desde la app. */
interface Paso {
  desdeLaApp: true; // así "volver" sabe que detrás hay una pantalla nuestra
  pantalla: Pantalla;
}
const paso = () => history.state as Partial<Paso> | null;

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

function leerRuta(hash: string): Ruta {
  if (hash === '#/mas') return { pantalla: 'mas', parada: null };
  if (hash === '#/favoritas') return { pantalla: 'favoritas', parada: null };
  const parada = /^#\/parada\/(\w+)$/.exec(hash)?.[1] ?? null;
  return { pantalla: (parada && paso()?.pantalla) || 'paradas', parada };
}

export const usarRuta = (): Ruta => leerRuta(useSyncExternalStore(suscribir, leer));

export const enlaceParada = (stopId: string) => `#/parada/${stopId}`;

/** Dónde está un elemento cuando no se pulsa: al soltar el dedo, lo que tiene .pulsa aún está algo encogido. */
export function medir(elemento: Element): DOMRect {
  const pulsado = elemento.closest<HTMLElement>('.pulsa');
  if (!pulsado) return elemento.getBoundingClientRect();
  pulsado.style.transition = pulsado.style.transform = 'none';
  const caja = elemento.getBoundingClientRect();
  pulsado.style.transition = pulsado.style.transform = '';
  return caja;
}

export function abrirParada(stopId: string, elemento?: Element, tipo: Origen['tipo'] = 'fila'): void {
  const caja = elemento && medir(elemento);
  origen = caja ? { tipo, arriba: caja.top, alto: caja.height } : null;
  const { pantalla } = leerRuta(location.hash);
  location.hash = enlaceParada(stopId);
  history.replaceState({ desdeLaApp: true, pantalla } satisfies Paso, '');
}

export const origenDeParada = () => origen;

export function volver(): void {
  if (paso()?.desdeLaApp) history.back();
  else location.replace('#/'); // se entró directamente por un enlace
}

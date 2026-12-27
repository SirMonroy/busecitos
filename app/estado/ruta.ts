import { useSyncExternalStore } from 'react';

// Las direcciones van detrás de "#" (/#/parada/000599): funcionan sin conexión y sin configurar el servidor.
export type Pantalla = 'paradas' | 'favoritas' | 'mapa' | 'ir' | 'mas';
/** Los dos campos del planificador. */
export type Extremo = 'desde' | 'hasta';

/** La parada se abre encima de la pantalla desde la que se ha tocado, y al cerrarla se vuelve a ella. */
export interface Ruta {
  pantalla: Pantalla;
  parada: string | null;
  bus: string | null; // la clave de un Proximo: con ella se ven todas sus paradas, encima de la parada
  editar: Extremo | null; // el campo del planificador que se está eligiendo
  linea: string | null; // la línea cuyo horario se mira, dentro de "Más"
  viaje: boolean; // el viaje que se sigue, dentro de "Ir a"
}

/** Lo que se apunta en el historial al abrir algo desde la app. */
interface Paso {
  desdeLaApp: true; // así "volver" sabe que detrás hay una pantalla nuestra
  pantalla: Pantalla;
  linea: string | null;
  viaje: boolean;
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

const PANTALLAS: Record<string, Pantalla> = { '#/favoritas': 'favoritas', '#/mapa': 'mapa', '#/ir': 'ir', '#/mas': 'mas' };

export const ENLACE_VIAJE = '#/viaje';

function leerRuta(hash: string): Ruta {
  const [, parada = null, bus = null] = /^#\/parada\/(\w+)(?:\/bus\/(\w+))?$/.exec(hash) ?? [];
  if (parada) return { pantalla: paso()?.pantalla ?? 'paradas', parada, bus, editar: null, linea: paso()?.linea ?? null, viaje: paso()?.viaje ?? false };
  const [, linea = null] = /^#\/linea\/(\w+)$/.exec(hash) ?? [];
  if (linea) return { pantalla: 'mas', parada, bus, editar: null, linea, viaje: false };
  if (hash === ENLACE_VIAJE) return { pantalla: 'ir', parada, bus, editar: null, linea, viaje: true };
  const editar = (/^#\/ir\/(desde|hasta)$/.exec(hash)?.[1] as Extremo | undefined) ?? null;
  return { pantalla: editar ? 'ir' : (PANTALLAS[hash] ?? 'paradas'), parada, bus, editar, linea, viaje: false };
}

export const usarRuta = (): Ruta => leerRuta(useSyncExternalStore(suscribir, leer));

export const enlaceLinea = (id: string) => `#/linea/${id}`;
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
  avanzar(enlaceParada(stopId));
}

/** Abre las paradas de un bus, encima de la parada desde la que se mira. */
export function abrirRecorrido(stopId: string, clave: string): void {
  avanzar(`${enlaceParada(stopId)}/bus/${clave}`);
}

/** Va a otra dirección recordando qué pantalla hay debajo, para que "volver" lo sepa. */
export function avanzar(enlace: string): void {
  const { pantalla, linea, viaje } = leerRuta(location.hash);
  location.hash = enlace;
  history.replaceState({ desdeLaApp: true, pantalla, linea, viaje } satisfies Paso, '');
}

export const origenDeParada = () => origen;

/** Cierra lo que esté encima: del recorrido a su parada, y de la parada a la pantalla de debajo. */
export function volver(): void {
  const { parada, bus } = leerRuta(location.hash);
  volverA(parada && bus ? enlaceParada(parada) : '#/');
}

/** Atrás, o a ese enlace si se entró directamente por una dirección. */
export function volverA(siNoHay: string): void {
  if (paso()?.desdeLaApp) history.back();
  else location.replace(siNoHay);
}

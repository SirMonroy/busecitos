import { useSyncExternalStore } from 'react';
import type { Punto } from '../../core/planificador.ts';
import { crearAlmacen } from './almacen.ts';
import type { Extremo } from './ruta.ts';
import type { Ubicacion } from './ubicacion.ts';

/**
 * Un extremo del viaje. La ubicación no tiene punto mientras se busca la primera vez. "vieja" es la posición que
 * había al pedirla: en cuanto llega otra se cambia el punto y se pone null, para que ya no se mueva más.
 */
export type Lugar = { tipo: 'ubicacion'; punto: Punto | null; vieja: Ubicacion | null } | { tipo: 'sitio'; nombre: string; punto: Punto };

export interface Viaje {
  desde: Lugar | null;
  hasta: Lugar | null;
  modo: 'ahora' | 'salir' | 'llegar';
  hora: number; // con "ahora", cuándo se calculó: el plan no cambia solo mientras se está siguiendo
  pedido: number; // cuándo se cambió algo por última vez
}

// A dónde vas no se envía. Se guarda en sessionStorage, que el navegador borra al cerrar la app, para no perder la
// ruta si la página se recarga. Dura dos horas, y de "Mi ubicación" no se guarda dónde es: se vuelve a pedir.
const CLAVE = 'busecitos.ruta';
const DURA = 2 * 3600;
const VACIO: Viaje = { desde: null, hasta: null, modo: 'ahora', hora: 0, pedido: 0 };

const sinPosicion = (l: Lugar | null): Lugar | null => (l?.tipo === 'ubicacion' ? { tipo: 'ubicacion', punto: null, vieja: { estado: 'apagada' } } : l);

const esLugar = (x: unknown): boolean => {
  if (x === null) return true;
  const { tipo, nombre, punto } = x as { tipo?: unknown; nombre?: unknown; punto?: Partial<Punto> | null };
  return tipo === 'ubicacion' ? punto === null : tipo === 'sitio' && typeof nombre === 'string' && Number.isFinite(punto?.lat) && Number.isFinite(punto?.lon);
};

function recuperar(): Viaje {
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Viaje | null;
    const reciente = !!v && Number.isFinite(v.hora) && Date.now() / 1000 - v.pedido < DURA;
    if (reciente && ['ahora', 'salir', 'llegar'].includes(v.modo) && esLugar(v.desde) && esLugar(v.hasta)) return v;
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Sin permiso para guardar, o dato roto.
  }
  return VACIO;
}

let viaje = recuperar();
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const usarViaje = (): Viaje => useSyncExternalStore(suscribir, () => viaje);
export const ahoraMismo = () => Math.floor(Date.now() / 1000);

export function cambiarViaje(cambio: Partial<Viaje>): void {
  viaje = { ...viaje, ...cambio, pedido: ahoraMismo() };
  if (viaje.modo === 'ahora') viaje.hora = viaje.pedido;
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ ...viaje, desde: sinPosicion(viaje.desde), hasta: sinPosicion(viaje.hasta) }));
  } catch {
    // Sigue valiendo mientras no se recargue.
  }
  oyentes.forEach((f) => f());
}

export const ponerLugar = (extremo: Extremo, lugar: Lugar) => cambiarViaje({ [extremo]: lugar });

const puntoDe = (u: Ubicacion): Punto | null => (u.estado === 'lista' ? { lat: u.lat, lon: u.lon } : null);

/** "Mi ubicación", recién pedida: usa la que haya hasta que llegue la nueva. */
export const dondeEstoy = (ubicacion: Ubicacion): Lugar => ({ tipo: 'ubicacion', punto: puntoDe(ubicacion), vieja: ubicacion });

/** El mismo lugar con la posición que acaba de llegar, si la estaba esperando. */
export function conPosicion<L extends Lugar | null>(lugar: L, ubicacion: Ubicacion): L | Lugar {
  if (lugar?.tipo !== 'ubicacion' || ubicacion.estado !== 'lista' || !lugar.vieja || lugar.vieja === ubicacion) return lugar;
  return { tipo: 'ubicacion', punto: puntoDe(ubicacion), vieja: null };
}

const MINUTOS = ['5', '10', '15', '20', '30'] as const;
export type Andar = (typeof MINUTOS)[number];
export const OPCIONES_ANDAR: readonly Andar[] = MINUTOS;
export const andarMaximo = crearAlmacen<Andar>('andar', '15', (x): x is Andar => MINUTOS.includes(x as Andar));

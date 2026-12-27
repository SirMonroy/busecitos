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

// Solo en la memoria de esta página: a dónde vas ni se guarda ni se envía.
let viaje: Viaje = { desde: null, hasta: null, modo: 'ahora', hora: 0, pedido: 0 };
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

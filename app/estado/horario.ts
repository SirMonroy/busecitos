import { useSyncExternalStore } from 'react';
import { crearIndice, type Indice } from '../../core/horario.ts';
import type { Horario } from '../../core/tipos.ts';

export type EstadoHorario = { estado: 'cargando' | 'error'; indice: null } | { estado: 'listo'; indice: Indice };

let actual: EstadoHorario = { estado: 'cargando', indice: null };
const oyentes = new Set<() => void>();
const poner = (nuevo: EstadoHorario) => {
  actual = nuevo;
  oyentes.forEach((f) => f());
};

/** Carga el horario. Se llama una vez al arrancar y al pulsar "Reintentar". */
export async function cargarHorario(): Promise<void> {
  try {
    const r = await fetch('/datos/horario.json');
    if (!r.ok) throw new Error(String(r.status));
    poner({ estado: 'listo', indice: crearIndice((await r.json()) as Horario) });
  } catch {
    if (actual.estado !== 'listo') poner({ estado: 'error', indice: null });
  }
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const usarHorario = (): EstadoHorario => useSyncExternalStore(suscribir, () => actual);

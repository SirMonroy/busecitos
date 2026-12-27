import { useCallback, useSyncExternalStore } from 'react';
import type { Llegada, RespuestaLlegadas } from '../../core/llegadas.ts';
import { usarAhora } from './reloj.ts';

const CADA = 15_000;
const ESPERA = 8_000;
const CADUCA = 60; // segundos: más viejo que esto ya no es "en directo"

export interface Directo {
  estado: 'cargando' | 'bien' | 'caido' | 'sin-conexion';
  llegadas: Llegada[] | null; // solo con estado "bien"
}

interface Seguimiento {
  respuesta: (RespuestaLlegadas & { recibida: number }) | null;
  fallo: boolean; // la última consulta no sirvió
}

const VACIO: Seguimiento = { respuesta: null, fallo: false };
const seguimientos = new Map<string, Seguimiento>();
const oyentes = new Map<string, Set<() => void>>();
const pedidas = new Map<string, number>(); // cuándo se consultó cada parada
let intervalo: ReturnType<typeof setInterval> | undefined;

const segundos = () => Date.now() / 1000;
const poner = (stopId: string, s: Seguimiento) => {
  seguimientos.set(stopId, s);
  oyentes.get(stopId)?.forEach((f) => f());
};

async function pedir(stopId: string): Promise<void> {
  pedidas.set(stopId, Date.now());
  try {
    const r = await fetch(`/api/llegadas/${stopId}`, { signal: AbortSignal.timeout(ESPERA) });
    if (!r.ok) throw new Error(String(r.status));
    const respuesta = (await r.json()) as RespuestaLlegadas;
    if (!Array.isArray(respuesta.llegadas) || typeof respuesta.edad !== 'number') throw new Error('respuesta rota');
    poner(stopId, { respuesta: { ...respuesta, recibida: segundos() }, fallo: respuesta.edad > CADUCA });
  } catch {
    poner(stopId, { respuesta: seguimientos.get(stopId)?.respuesta ?? null, fallo: true });
  }
}

const pedirTodas = () => {
  if (!document.hidden) for (const stopId of oyentes.keys()) void pedir(stopId);
};
const alVolver = () => {
  if (document.hidden) return;
  clearInterval(intervalo);
  intervalo = setInterval(pedirTodas, CADA);
  pedirTodas();
};

function suscribir(stopId: string, f: () => void) {
  if (!oyentes.size) {
    intervalo = setInterval(pedirTodas, CADA);
    document.addEventListener('visibilitychange', alVolver);
    addEventListener('online', alVolver);
    addEventListener('offline', pedirTodas);
  }
  const grupo = oyentes.get(stopId) ?? new Set();
  oyentes.set(stopId, grupo.add(f));
  if (Date.now() - (pedidas.get(stopId) ?? 0) > CADA) void pedir(stopId);
  return () => {
    grupo.delete(f);
    if (!grupo.size) oyentes.delete(stopId);
    if (oyentes.size) return;
    clearInterval(intervalo);
    document.removeEventListener('visibilitychange', alVolver);
    removeEventListener('online', alVolver);
    removeEventListener('offline', pedirTodas);
  };
}

const nada = () => () => {};

/**
 * Llegadas en directo de una parada, consultadas cada 15 s con la pantalla visible. Con null no consulta nada.
 * Varias pantallas pueden seguir la misma parada: comparten las consultas.
 */
export function usarDirecto(stopId: string | null): Directo {
  const ahora = usarAhora();
  const s = useSyncExternalStore(
    useCallback((f: () => void) => (stopId ? suscribir(stopId, f) : nada()), [stopId]),
    () => (stopId ? seguimientos.get(stopId) : undefined) ?? VACIO,
  );
  if (s.respuesta && s.respuesta.edad + ahora - s.respuesta.recibida <= CADUCA) return { estado: 'bien', llegadas: s.respuesta.llegadas };
  if (!navigator.onLine) return { estado: 'sin-conexion', llegadas: null };
  return { estado: s.fallo ? 'caido' : 'cargando', llegadas: null };
}

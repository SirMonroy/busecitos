import { useSyncExternalStore } from 'react';
import { crearIndice, type Indice } from '../../core/horario.ts';
import type { Horario } from '../../core/tipos.ts';

export type EstadoHorario = { estado: 'cargando' | 'error'; indice: null } | { estado: 'listo'; indice: Indice };

const CADA = 6 * 3600_000;
const ESPERA = 20_000;

let actual: EstadoHorario = { estado: 'cargando', indice: null };
let texto: string | null = null; // el JSON que se está usando, para saber si el del servidor es distinto
let consultado = 0; // última vez que el servidor respondió con un horario válido
let consultando = false;
const oyentes = new Set<() => void>();
const poner = (nuevo: EstadoHorario) => {
  actual = nuevo;
  oyentes.forEach((f) => f());
};

/** Empieza a usar un horario. Lanza un error, sin tocar el actual, si está roto. */
function usar(json: string): void {
  const h = JSON.parse(json) as Partial<Horario> | null;
  if (h?.formato !== 1 || !h.lineas?.length || !h.paradas?.length || !h.viajes?.length) throw new Error('horario roto');
  const indice = crearIndice(h as Horario);
  texto = json;
  poner({ estado: 'listo', indice });
}

// IndexedDB es la base de datos del navegador: aguanta sin conexión y admite más que localStorage.
// Aquí solo tiene un cajón ("horario") con un dato ("actual").
function enBase<T>(modo: IDBTransactionMode, hacer: (cajon: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((bien, mal) => {
    const abrir = indexedDB.open('busecitos', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('horario');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => {
      const base = abrir.result;
      const cambio = base.transaction('horario', modo);
      const peticion = hacer(cambio.objectStore('horario'));
      cambio.oncomplete = () => {
        base.close();
        bien(peticion.result);
      };
      cambio.onabort = () => {
        base.close();
        mal(cambio.error);
      };
    };
  });
}

async function abrirGuardado(): Promise<void> {
  try {
    const guardado = await enBase<unknown>('readonly', (cajon) => cajon.get('actual'));
    // Si el servidor ha contestado antes, lo suyo es más nuevo.
    if (typeof guardado === 'string' && texto === null) usar(guardado);
  } catch {
    // Sin IndexedDB o con el guardado roto: queda el del servidor.
  }
}

async function consultar(): Promise<void> {
  try {
    const r = await fetch('/datos/horario.json', { signal: AbortSignal.timeout(ESPERA) });
    if (!r.ok) throw new Error(String(r.status));
    const nuevo = await r.text();
    if (nuevo !== texto) {
      usar(nuevo);
      enBase('readwrite', (cajon) => cajon.put(nuevo, 'actual')).catch(() => {}); // si no se puede guardar, vale mientras esté abierta
    }
    consultado = Date.now();
  } catch {
    // Sin conexión o con el nuevo roto: se sigue con el que hubiera.
  }
}

/** Usa el horario guardado al momento y, a la vez, mira si hay otro. Se llama al arrancar y al pulsar "Reintentar". */
export async function cargarHorario(): Promise<void> {
  if (consultando) return;
  consultando = true;
  if (actual.estado === 'error') poner({ estado: 'cargando', indice: null });
  await Promise.all([texto === null && abrirGuardado(), consultar()]);
  consultando = false;
  if (actual.estado !== 'listo') poner({ estado: 'error', indice: null });
}

// Al volver a la app. Si la última consulta falló, "consultado" es viejo y se repite.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - consultado > CADA) void cargarHorario();
});

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const usarHorario = (): EstadoHorario => useSyncExternalStore(suscribir, () => actual);

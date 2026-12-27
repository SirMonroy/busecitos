import { useEffect, useMemo, useState } from 'react';
import { descomprimir, type PuntoTrazado, type Trazados } from '../../core/trazados.ts';

const ESPERA = 20_000;
const NINGUNO: ReadonlyMap<string, PuntoTrazado[][]> = new Map();

let bajados: Trazados | null = null; // se piden una vez, al abrir el mapa

/** El recorrido de cada línea por las calles. Sin conexión puede faltar, como las propias calles: el mapa sigue. */
export function usarTrazados(): ReadonlyMap<string, PuntoTrazado[][]> {
  const [trazados, ponerTrazados] = useState(bajados);
  useEffect(() => {
    if (bajados) return;
    let vivo = true;
    const pedir = async () => {
      if (bajados) return;
      try {
        const r = await fetch('/datos/trazados.json', { signal: AbortSignal.timeout(ESPERA) });
        if (!r.ok) return;
        bajados = (await r.json()) as Trazados;
        if (vivo) ponerTrazados(bajados);
      } catch {
        // Se vuelve a pedir al recuperar la conexión o al abrir otra vez el mapa.
      }
    };
    void pedir();
    addEventListener('online', pedir);
    return () => {
      vivo = false;
      removeEventListener('online', pedir);
    };
  }, []);
  return useMemo(() => {
    try {
      return trazados ? new Map(Object.entries(trazados).map(([linea, tramos]) => [linea, tramos.map(descomprimir)])) : NINGUNO;
    } catch {
      return NINGUNO; // archivo roto
    }
  }, [trazados]);
}

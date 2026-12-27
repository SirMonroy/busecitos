import { useEffect, useState } from 'react';
import type { Bus, RespuestaBuses } from '../../core/buses.ts';
import { usarAhora } from './reloj.ts';

const CADA = 15_000;
const ESPERA = 8_000;
const VIEJO = 60; // segundos: a partir de aquí se atenúa
const CADUCA = 180; // y a partir de aquí ya no se enseña

export interface BusVivo extends Bus {
  edad: number;
  viejo: boolean;
}

/** Dónde están los buses, preguntando cada 15 s con la pantalla visible. "fallo": la última vez no se pudo. */
export function usarBuses(activo: boolean): { buses: BusVivo[]; fallo: boolean } {
  const ahora = usarAhora();
  const [dato, ponerDato] = useState<{ respuesta: RespuestaBuses; recibida: number } | null>(null);
  const [fallo, ponerFallo] = useState(false);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const pedir = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/buses', { signal: AbortSignal.timeout(ESPERA) });
        if (!r.ok) throw new Error(String(r.status));
        const respuesta = (await r.json()) as RespuestaBuses;
        if (!Array.isArray(respuesta.buses)) throw new Error('respuesta rota');
        if (!vivo) return;
        ponerDato({ respuesta, recibida: Date.now() / 1000 });
        ponerFallo(false);
      } catch {
        if (vivo) ponerFallo(true);
      }
    };
    const pedirYa = () => void pedir();
    pedirYa();
    const intervalo = setInterval(pedirYa, CADA);
    document.addEventListener('visibilitychange', pedirYa);
    addEventListener('online', pedirYa);
    return () => {
      vivo = false;
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', pedirYa);
      removeEventListener('online', pedirYa);
    };
  }, [activo]);

  const pasado = dato ? Math.max(0, Math.round(ahora - dato.recibida)) : 0;
  const buses = (dato?.respuesta.buses ?? []).map((b) => ({ ...b, edad: b.edad + pasado, viejo: b.edad + pasado > VIEJO })).filter((b) => b.edad <= CADUCA);
  return { buses, fallo };
}

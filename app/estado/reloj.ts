import { useSyncExternalStore } from 'react';

const CADA = 5000;
const segundos = () => Math.floor(Date.now() / 1000);

let ahora = segundos();
let intervalo: ReturnType<typeof setInterval> | undefined;
const oyentes = new Set<() => void>();

const tic = () => {
  if (document.hidden) return;
  ahora = segundos();
  oyentes.forEach((f) => f());
};

function suscribir(f: () => void) {
  if (!oyentes.size) {
    ahora = segundos();
    intervalo = setInterval(tic, CADA);
    document.addEventListener('visibilitychange', tic);
  }
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
    if (oyentes.size) return;
    clearInterval(intervalo);
    document.removeEventListener('visibilitychange', tic);
  };
}

/** Hora actual en segundos Unix. Se actualiza cada 5 s, solo con la pantalla visible. */
export const usarAhora = () => useSyncExternalStore(suscribir, () => ahora);

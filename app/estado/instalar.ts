import { useSyncExternalStore } from 'react';

/** Evento de Chrome y Edge que permite poner un botón propio para instalar. Los tipos del navegador no lo traen. */
interface AvisoInstalar extends Event {
  prompt(): Promise<unknown>;
}

/** Cómo se instala aquí: ya lo está, con un botón, con los pasos del iPhone o desde el menú del navegador. */
export type Instalacion = 'instalada' | 'boton' | 'iphone' | 'menu';

const comoApp = matchMedia('(display-mode: standalone)');
// El iPad dice que es un Mac, pero ningún Mac tiene pantalla táctil.
export const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

let aviso: AvisoInstalar | null = null;
let recienInstalada = false;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

// El evento llega una vez, al poco de abrir: hay que escucharlo desde el principio (lo importa main.tsx).
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // que no salga además el cartel del navegador
  aviso = e as AvisoInstalar;
  avisar();
});
addEventListener('appinstalled', () => {
  aviso = null;
  recienInstalada = true;
  avisar();
});
comoApp.addEventListener('change', avisar);

function leer(): Instalacion {
  if (recienInstalada || comoApp.matches || (navigator as { standalone?: boolean }).standalone) return 'instalada';
  if (aviso) return 'boton';
  return esIphone ? 'iphone' : 'menu';
}

export function instalar(): void {
  void aviso?.prompt();
  aviso = null; // solo sirve una vez; si dice que no, el navegador mandará otro cuando quiera
  avisar();
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const usarInstalacion = (): Instalacion => useSyncExternalStore(suscribir, leer);

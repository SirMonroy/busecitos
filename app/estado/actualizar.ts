import { useSyncExternalStore } from 'react';

// El service worker es un programa que el navegador guarda aparte de la página. El nuestro (sw.js, lo genera
// vite-plugin-pwa al construir) guarda los archivos de la app y los sirve él, y por eso se abre sin conexión.
// Cuando se publica otra versión, la nueva se descarga y se queda esperando hasta que se le da paso aquí.

let registro: ServiceWorkerRegistration | undefined;
let hayNueva = false; // descargada y esperando
let recargar = false; // la nueva ya manda, pero esta página sigue siendo la vieja
let pedida = false; // se ha pulsado "Actualizar"
const oyentes = new Set<() => void>();

const revisar = () => {
  // Sin "active" es la primera instalación: no hay ninguna versión vieja que cambiar.
  hayNueva = recargar || Boolean(registro?.waiting && registro.active);
  oyentes.forEach((f) => f());
  if (document.hidden) aplicar();
};

function aplicar(): void {
  if (recargar) location.reload();
  else registro?.waiting?.postMessage({ type: 'SKIP_WAITING' }); // al tomar el mando salta "controllerchange"
}

export function iniciarActualizaciones(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let teniaVersion = sw.controller !== null;
  sw.addEventListener('controllerchange', () => {
    if (!teniaVersion) {
      teniaVersion = true; // primera visita: la página ya es de esta versión
      return;
    }
    recargar = true;
    if (pedida) location.reload();
    else revisar(); // si está a la vista (otra pestaña la ha activado), espera a que se deje de usar
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) aplicar();
    else registro?.update().catch(() => {}); // sin conexión: se mira la próxima vez
  });
  sw.register('/sw.js')
    .then((r) => {
      registro = r;
      r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', revisar));
      revisar();
    })
    .catch(() => {}); // sin service worker la app funciona igual, pero solo con conexión
}

export function actualizarAhora(): void {
  pedida = true;
  aplicar();
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

/** Si hay una versión nueva de la app esperando. */
export const usarHayNueva = () => useSyncExternalStore(suscribir, () => hayNueva);

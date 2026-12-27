import { useSyncExternalStore } from 'react';

export type Ubicacion =
  | { estado: 'apagada' | 'buscando' | 'denegada' | 'sin-senal' }
  | { estado: 'lista'; lat: number; lon: number };

const CADUCA = 60_000; // al volver a la app, una posición más vieja que esto se pide otra vez

// Solo vive en la memoria de esta página: ni se guarda ni se envía.
let actual: Ubicacion = { estado: 'apagada' };
let pidiendo = false;
let cuando = 0;
const oyentes = new Set<() => void>();
const poner = (nueva: Ubicacion) => {
  actual = nueva;
  oyentes.forEach((f) => f());
};

/** Pide la posición. Si aún no hay permiso, el navegador lo pregunta: llamar solo al pulsar un botón. */
export function pedirUbicacion(): void {
  if (pidiendo) return;
  if (!navigator.geolocation) return poner({ estado: 'sin-senal' });
  pidiendo = true;
  if (actual.estado !== 'lista') poner({ estado: 'buscando' }); // al refrescar, la anterior sigue a la vista
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      pidiendo = false;
      cuando = Date.now();
      poner({ estado: 'lista', lat: coords.latitude, lon: coords.longitude });
    },
    (error) => {
      pidiendo = false;
      poner({ estado: error.code === error.PERMISSION_DENIED ? 'denegada' : 'sin-senal' });
    },
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
  );
}

/** Usa la ubicación sin preguntar nada, solo si el permiso ya estaba dado. */
async function usarSiHayPermiso(): Promise<void> {
  try {
    const permiso = await navigator.permissions.query({ name: 'geolocation' });
    if (permiso.state === 'granted') pedirUbicacion();
  } catch {
    // El navegador no sabe decirlo: queda el botón.
  }
}

void usarSiHayPermiso();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (actual.estado !== 'lista') void usarSiHayPermiso(); // puede venir de dar el permiso en los ajustes
  else if (Date.now() - cuando > CADUCA) pedirUbicacion();
});

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const usarUbicacion = (): Ubicacion => useSyncExternalStore(suscribir, () => actual);

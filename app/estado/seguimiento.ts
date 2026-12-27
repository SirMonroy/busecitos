import { useEffect, useMemo } from 'react';
import type { Indice } from '../../core/horario.ts';
import type { Opcion } from '../../core/planificador.ts';
import { paradasQueMirar, ponerAlDia, situacion, viajeDe, type Retrasos, type Situacion, type ViajeSeguido } from '../../core/seguimiento.ts';
import { idioma } from './ajustes.ts';
import { crearAlmacen } from './almacen.ts';
import { usarDirecto } from './directo.ts';
import { esIphone } from './instalar.ts';
import { usarAhora } from './reloj.ts';
import { avanzar, ENLACE_VIAJE } from './ruta.ts';

// El viaje que se sigue. La app calcula por su cuenta dónde está el bus, así que la burbuja funciona aunque no haya
// avisos. Con permiso, además, nuestro servidor hace el mismo cálculo y manda las notificaciones.

export type Avisos = 'activando' | 'bien' | 'instalar' | 'denegado' | 'no_disponible' | 'fallo';

export interface Seguido {
  clave: string; // de la Opcion
  destino: string; // solo en el móvil
  viaje: ViajeSeguido;
  retrasos: Retrasos;
  avisos: Avisos;
  id: string | null; // el del servidor, si hay avisos
}

const esSeguido = (x: unknown): x is Seguido | null => {
  if (x === null) return true;
  const s = x as Partial<Seguido>;
  return typeof s === 'object' && Array.isArray(s.viaje?.buses) && s.viaje.buses.length > 0 && Array.isArray(s.retrasos) && typeof s.destino === 'string' && typeof s.avisos === 'string';
};
export const seguido = crearAlmacen<Seguido | null>('viaje', null, esSeguido);

const ACABADO = 600; // "Has llegado" se queda a la vista este rato
const ESPERA = 10_000;
// Safari no sabe cambiar una notificación por otra sin avisar: allí solo se mandan los momentos importantes.
export const seActualiza = !esIphone && !(/Safari/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent));

/** Cambia solo el viaje que se estaba siguiendo al empezar: entretanto se puede haber elegido otro. */
function cambiar(clave: string, cambio: Partial<Seguido>): boolean {
  const s = seguido.leer();
  if (s?.clave !== clave) return false;
  seguido.poner({ ...s, ...cambio });
  return true;
}

export function seguir(indice: Indice, opcion: Opcion, destino: string): void {
  const viaje = viajeDe(indice, opcion, Date.now() / 1000);
  if (!viaje) return;
  dejar();
  seguido.poner({ clave: opcion.clave, destino, viaje, retrasos: viaje.buses.map(() => null), avisos: 'activando', id: null });
  void activarAvisos();
  avanzar(ENLACE_VIAJE);
}

/** Pide permiso y encarga los avisos. Hay que llamarla al pulsar un botón: si no, el navegador no pregunta. */
export async function activarAvisos(): Promise<void> {
  const s = seguido.leer();
  if (!s) return;
  const { clave, viaje } = s;
  if (!('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) {
    cambiar(clave, { avisos: esIphone ? 'instalar' : 'no_disponible' });
    return;
  }
  cambiar(clave, { avisos: 'activando' });
  try {
    if ((await Notification.requestPermission()) !== 'granted') {
      cambiar(clave, { avisos: 'denegado' });
      return;
    }
    const registro = await navigator.serviceWorker.getRegistration();
    if (!registro) throw new Error('sin service worker');
    const suscripcion = await suscribirse(registro);
    const { endpoint, keys } = suscripcion.toJSON();
    const { id } = await pedir<{ id: string }>('/api/viajes', {
      method: 'POST',
      body: JSON.stringify({ suscripcion: { endpoint, p256dh: keys!.p256dh, auth: keys!.auth }, idioma: idioma.leer(), continuo: seActualiza, viaje }),
    });
    // Si mientras tanto se ha dejado de seguir, el servidor tampoco debe hacerlo.
    if (!cambiar(clave, { avisos: 'bien', id }) && !seguido.leer()) void pedir(`/api/viajes/${id}`, { method: 'DELETE' }).catch(() => {});
  } catch {
    cambiar(clave, { avisos: 'fallo' });
  }
}

async function pedir<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  const r = await fetch(ruta, { ...opciones, signal: AbortSignal.timeout(ESPERA) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

const enBase64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** La dirección a la que el servidor manda los avisos de este móvil. Si la clave del servidor ha cambiado, otra. */
async function suscribirse(registro: ServiceWorkerRegistration): Promise<PushSubscription> {
  const { clave } = await pedir<{ clave: string }>('/api/viajes/clave');
  const anterior = await registro.pushManager.getSubscription();
  if (anterior) {
    const suya = anterior.options.applicationServerKey;
    if (suya && enBase64(suya) === clave) return anterior;
    await anterior.unsubscribe();
  }
  return registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
}

/** Deja de seguir el viaje, aquí y en el servidor, y quita la notificación. */
export function dejar(): void {
  const s = seguido.leer();
  if (!s) return;
  seguido.poner(null);
  if (s.id) void pedir(`/api/viajes/${s.id}`, { method: 'DELETE' }).catch(() => {}); // sin conexión: se borra solo al terminar
  void quitarNotificaciones();
}

async function quitarNotificaciones(): Promise<void> {
  try {
    const registro = await navigator.serviceWorker.getRegistration();
    (await registro?.getNotifications())?.forEach((n) => n.close());
  } catch {
    // Sin notificaciones en este navegador.
  }
}

/** Mira si el viaje se dejó de seguir desde el botón de la notificación, con la app cerrada. */
async function comprobar(): Promise<void> {
  const s = seguido.leer();
  if (!s?.id || document.hidden) return;
  const { fase } = situacion(s.viaje, s.retrasos, Date.now() / 1000);
  if (fase !== 'esperar' && fase !== 'abordo') return;
  try {
    const { sigue } = await pedir<{ sigue: boolean }>(`/api/viajes/${s.id}`);
    if (!sigue && seguido.leer()?.clave === s.clave) dejar();
  } catch {
    // Sin conexión: se sigue como estaba.
  }
}

export function iniciarSeguimiento(): void {
  // Si la app se cerró mientras se activaban, nadie va a terminar de hacerlo: "fallo" ofrece el botón para repetir.
  const s = seguido.leer();
  if (s?.avisos === 'activando') seguido.poner({ ...s, avisos: 'fallo' });
  void comprobar();
  document.addEventListener('visibilitychange', () => void comprobar());
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent<{ tipo?: string; id?: string }>) => {
    if (e.data.tipo === 'ver-viaje' && location.hash !== ENLACE_VIAJE) avanzar(ENLACE_VIAJE);
    if (e.data.tipo === 'viaje-parado' && seguido.leer()?.id === e.data.id) dejar();
  });
}

export interface EnMarcha extends Seguido {
  situacion: Situacion;
}

/** El viaje que se sigue y por dónde va ahora. Lo usa un solo componente: consulta el directo y guarda lo que sabe. */
export function usarEnMarcha(): EnMarcha | null {
  const s = seguido.usar();
  const ahora = usarAhora();
  const antes = s && situacion(s.viaje, s.retrasos, ahora);
  const [una = null, otra = null] = s && antes ? paradasQueMirar(s.viaje, antes) : [];
  const enUna = usarDirecto(una).llegadas;
  const enOtra = usarDirecto(otra).llegadas;

  const retrasos = useMemo(
    () => (s && (enUna || enOtra) ? ponerAlDia(s.viaje, s.retrasos, (id) => (id === una ? enUna : id === otra ? enOtra : null), ahora) : s?.retrasos),
    [s, una, otra, enUna, enOtra, ahora],
  );
  // Se guarda por si se cierra la app, pero no cada 5 s solo porque haya pasado el tiempo.
  const cambia = !!s && !!retrasos && retrasos.some((r, i) => r && (r.segundos !== s.retrasos[i]?.segundos || r.visto - s.retrasos[i]!.visto > 30));
  useEffect(() => {
    if (cambia) cambiar(s.clave, { retrasos });
  }, [cambia, retrasos]);

  const actual = s && retrasos ? situacion(s.viaje, retrasos, ahora) : null;
  const caducado = !!actual && ahora > actual.hora + ACABADO && (actual.fase === 'fin' || actual.fase === 'perdido');
  useEffect(() => {
    if (caducado) dejar();
  }, [caducado]);
  return s && retrasos && actual && !caducado ? { ...s, retrasos, situacion: actual } : null;
}

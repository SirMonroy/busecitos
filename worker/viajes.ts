// /api/viajes: empezar y dejar de seguir un viaje. Cada móvil tiene un solo Durable Object, y por tanto un solo viaje.
import { AVISADORES } from '../config.ts';
import { DURACION_MAXIMA, situacion, type BusSeguido, type ViajeSeguido } from '../core/seguimiento.ts';
import { LINEAS, PARADAS } from './horario.ts';
import { claveBuena, clavePublica, deBase64, type Suscripcion } from './push.ts';
import { responder } from './responder.ts';

export interface Entorno {
  SEGUIMIENTO: DurableObjectNamespace;
  VAPID?: string;
}

/** Lo que manda el móvil. */
export interface Encargo {
  suscripcion: Suscripcion;
  idioma: 'es' | 'gl';
  continuo: boolean; // true: notificación que se actualiza sola. false: solo los momentos clave (iPhone)
  viaje: ViajeSeguido;
}

const MAXIMO = 16_384; // caracteres; en bytes, cuatro veces más como mucho

const esHora = (x: unknown, desde: number, hasta: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= desde && x <= hasta;

function leerSuscripcion(dato: unknown): Suscripcion {
  const { endpoint, p256dh, auth } = (dato ?? {}) as Record<string, unknown>;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string' || endpoint.length > 1000) throw new Error('suscripción');
  const { protocol, hostname, port, username } = new URL(endpoint);
  if (protocol !== 'https:' || port || username || !AVISADORES.some((a) => a.test(hostname))) throw new Error('servidor de notificaciones desconocido');
  if (deBase64(p256dh).length !== 65 || deBase64(auth).length !== 16) throw new Error('claves');
  return { endpoint, p256dh, auth };
}

function leerBus(dato: unknown, ahora: number): BusSeguido {
  const { linea, viaje, fecha, andar, paradas } = (dato ?? {}) as Record<string, unknown>;
  if (typeof linea !== 'string' || !LINEAS.has(linea) || typeof viaje !== 'string' || !/^\w{1,40}$/.test(viaje)) throw new Error('bus');
  if (typeof fecha !== 'string' || !/^\d{8}$/.test(fecha) || !esHora(andar, 0, 7200)) throw new Error('bus');
  if (!Array.isArray(paradas) || paradas.length < 2 || paradas.length > 100) throw new Error('paradas');
  let antes = ahora - DURACION_MAXIMA;
  const buenas = paradas.map((p: unknown): [string, number] => {
    const [id, hora] = Array.isArray(p) ? (p as unknown[]) : [];
    if (typeof id !== 'string' || !PARADAS.has(id) || !esHora(hora, antes, ahora + DURACION_MAXIMA + 60)) throw new Error('parada');
    antes = hora;
    return [id, hora];
  });
  return { linea, viaje, fecha, andar, paradas: buenas };
}

/** Comprueba el encargo. Lo que llega de fuera puede ser cualquier cosa: si algo no cuadra, falla. */
export function leerEncargo(texto: string, ahora: number): Encargo {
  if (texto.length > MAXIMO) throw new Error('demasiado grande');
  const { suscripcion, idioma, continuo, viaje } = (JSON.parse(texto) ?? {}) as Record<string, unknown>;
  const buses = (viaje as { buses?: unknown } | null | undefined)?.buses;
  if ((idioma !== 'es' && idioma !== 'gl') || typeof continuo !== 'boolean') throw new Error('opciones');
  if (!Array.isArray(buses) || !buses.length || buses.length > 3) throw new Error('viaje');
  const leido: ViajeSeguido = { buses: buses.map((b) => leerBus(b, ahora)) };
  if (situacion(leido, [], ahora).fase === 'fin') throw new Error('viaje terminado');
  return { suscripcion: leerSuscripcion(suscripcion), idioma, continuo, viaje: leido };
}

/** El nombre del objeto sale de la suscripción, que es secreta: solo ese móvil lo sabe. */
async function idDe({ endpoint }: Suscripcion): Promise<string> {
  const huella = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return [...huella].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Una petición hecha desde la página de otra web. Las que no salen de un navegador no traen Origin. */
function esAjena(peticion: Request): boolean {
  const origen = peticion.headers.get('Origin');
  if (peticion.method === 'GET' || origen === null) return false;
  return origen !== new URL(peticion.url).origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen);
}

const noPermitido = (Allow: string) => responder({ error: 'metodo_no_permitido' }, 405, { Allow });

export async function atenderViajes(peticion: Request, ruta: string, { SEGUIMIENTO, VAPID }: Entorno): Promise<Response> {
  if (esAjena(peticion)) return responder({ error: 'otra_web' }, 403);
  if (!VAPID) return responder({ error: 'sin_avisos' }, 503);
  const objeto = (id: string) => SEGUIMIENTO.get(SEGUIMIENTO.idFromName(id));

  if (ruta === '/api/viajes/clave') return peticion.method === 'GET' ? responder({ clave: clavePublica(VAPID) }) : noPermitido('GET');

  if (ruta === '/api/viajes') {
    if (peticion.method !== 'POST') return noPermitido('POST');
    let encargo: Encargo;
    try {
      if (Number(peticion.headers.get('Content-Length')) > MAXIMO * 4) throw new Error('demasiado grande'); // sin leerlo
      encargo = leerEncargo(await peticion.text(), Date.now() / 1000);
      if (!(await claveBuena(encargo.suscripcion))) throw new Error('claves');
    } catch {
      return responder({ error: 'peticion_no_valida' }, 400);
    }
    const id = await idDe(encargo.suscripcion);
    const r = await objeto(id).fetch('https://seguimiento/', { method: 'POST', body: JSON.stringify({ ...encargo, id }) });
    return r.ok ? responder({ id }, 201) : responder({ error: 'sin_avisos' }, 503);
  }

  const [, id, silencio] = /^\/api\/viajes\/([0-9a-f]{64})(\/silencio)?$/.exec(ruta) ?? [];
  if (!id) return responder({ error: 'no_encontrado' }, 404);
  const permitidos = silencio ? ['POST'] : ['GET', 'DELETE'];
  if (!permitidos.includes(peticion.method)) return noPermitido(permitidos.join(', '));
  const r = await objeto(id).fetch('https://seguimiento/', { method: silencio ? 'PATCH' : peticion.method });
  return responder(await r.json());
}

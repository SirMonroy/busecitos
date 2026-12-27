// Mandar una notificación a un móvil (Web Push). El mensaje va cifrado para ese móvil: el servidor de Google o
// Apple que lo reparte no puede leerlo. Normas: RFC 8291 (cifrado), RFC 8188 (formato) y RFC 8292 (VAPID, la firma
// que demuestra que somos nosotros).
import { ENLACES } from '../config.ts';

export interface Suscripcion {
  endpoint: string;
  p256dh: string; // clave pública del móvil
  auth: string;
}

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const FIRMA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const DURA = 12 * 3600; // la firma. Apple pide no renovarla más de una vez por hora
const ESPERA = 10_000;

const letras = (texto: string) => new TextEncoder().encode(texto);

export function aBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export function deBase64(texto: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(texto.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
}

function juntar(...partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const todo = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    todo.set(p, i);
    i += p.length;
  }
  return todo;
}

async function derivar(secreto: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const clave = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, clave, bytes * 8));
}

/** El tercer dato solo se fija en las pruebas: de normal, cada mensaje estrena claves. */
export async function cifrar(texto: string, { p256dh, auth }: Suscripcion, fijo?: { claves: CryptoKeyPair; salt: Uint8Array<ArrayBuffer> }): Promise<Uint8Array<ArrayBuffer>> {
  const claves = fijo?.claves ?? ((await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair);
  const salt = fijo?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const suya = deBase64(p256dh);
  const nuestra = new Uint8Array((await crypto.subtle.exportKey('raw', claves.publicKey)) as ArrayBuffer);
  const otra = await crypto.subtle.importKey('raw', suya, EC, false, []);
  // Los tipos de Cloudflare llaman "$public" a lo que el estándar, y el propio Worker, llaman "public".
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: otra } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0], claves.privateKey, 256));
  const secreto = await derivar(comun, deBase64(auth), juntar(letras('WebPush: info\0'), suya, nuestra), 32);
  const clave = await derivar(secreto, salt, letras('Content-Encoding: aes128gcm\0'), 16);
  const iv = await derivar(secreto, salt, letras('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', clave, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, juntar(letras(texto), new Uint8Array([2]))));
  return juntar(salt, new Uint8Array([0, 0, 16, 0, nuestra.length]), nuestra, cifrado); // trozos de 4096 bytes
}

/** El secreto VAPID es "pública.privada", en base64url. Lo genera worker/clave.ts. */
export const clavePublica = (vapid: string): string => vapid.split('.')[0]!;

export interface Firma {
  cabecera: string;
  caduca: number;
}

export async function firmar(vapid: string, endpoint: string, ahora: number): Promise<Firma> {
  const [publica, d] = vapid.trim().split('.') as [string, string];
  const punto = deBase64(publica);
  const jwk = { kty: 'EC', crv: 'P-256', x: aBase64(punto.slice(1, 33)), y: aBase64(punto.slice(33)), d };
  const clave = await crypto.subtle.importKey('jwk', jwk, FIRMA, false, ['sign']);
  const caduca = Math.floor(ahora) + DURA;
  const datos = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: caduca, sub: ENLACES.codigo }].map((x) => aBase64(letras(JSON.stringify(x)))).join('.');
  const firma = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, letras(datos)));
  return { cabecera: `vapid t=${datos}.${aBase64(firma)}, k=${publica}`, caduca };
}

/** Si la clave del móvil es de verdad un punto de la curva. Una inventada con el tamaño justo fallaría en cada envío. */
export async function claveBuena({ p256dh }: Suscripcion): Promise<boolean> {
  try {
    await crypto.subtle.importKey('raw', deBase64(p256dh), EC, false, []);
    return true;
  } catch {
    return false;
  }
}

/**
 * "caducada": el móvil ha quitado el permiso o ha desinstalado la app, y no hay que volver a escribirle.
 * "rechazada": el servidor de notificaciones no quiere este mensaje. "fallo": puede que a la próxima salga bien.
 */
export type Envio = 'bien' | 'caducada' | 'rechazada' | 'fallo';

const PASAJEROS = [408, 429]; // tarda demasiado, o vamos demasiado rápido

export async function enviar(suscripcion: Suscripcion, firma: Firma, mensaje: unknown, dura: number): Promise<Envio> {
  let body: Uint8Array<ArrayBuffer>;
  try {
    body = await cifrar(JSON.stringify(mensaje), suscripcion);
  } catch {
    console.error('Notificación sin cifrar: las claves del móvil no valen');
    return 'caducada';
  }
  try {
    const r = await fetch(suscripcion.endpoint, {
      method: 'POST',
      headers: { Authorization: firma.cabecera, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(dura), Urgency: 'high' },
      body,
      signal: AbortSignal.timeout(ESPERA),
      redirect: 'manual',
    });
    await r.body?.cancel();
    if (r.ok) return 'bien';
    console.error('Notificación rechazada:', r.status);
    if (r.status === 404 || r.status === 410) return 'caducada';
    return r.status >= 400 && r.status < 500 && !PASAJEROS.includes(r.status) ? 'rechazada' : 'fallo';
  } catch (e) {
    console.error('Notificación sin enviar:', e instanceof Error ? e.message : e);
    return 'fallo';
  }
}

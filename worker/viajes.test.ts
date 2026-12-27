import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FUENTES } from '../config.ts';
import { LINEAS, PARADAS } from './horario.ts';
import type { Entorno } from './viajes.ts';

const vapid = await (async () => {
  const { publicKey, privateKey } = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const publica = Buffer.from((await crypto.subtle.exportKey('raw', publicKey)) as ArrayBuffer).toString('base64url');
  return `${publica}.${((await crypto.subtle.exportKey('jwk', privateKey)) as JsonWebKey).d}`;
})();
const movil = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
const auth = crypto.getRandomValues(new Uint8Array(16));
const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString('base64url');
const suscripcion = { endpoint: 'https://fcm.googleapis.com/fcm/send/movil', p256dh: b64(new Uint8Array((await crypto.subtle.exportKey('raw', movil.publicKey)) as ArrayBuffer)), auth: b64(auth) };

/** Lo que hace el móvil al recibir el mensaje: si no se descifra, aquí falla. */
async function descifrar(cuerpo: Uint8Array): Promise<{ titulo: string; texto: string; suena: boolean; parar: string; id: string }> {
  const hkdf = async (ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, n: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(salt), info: new Uint8Array(info) }, await crypto.subtle.importKey('raw', new Uint8Array(ikm), 'HKDF', false, ['deriveBits']), n * 8));
  const salt = cuerpo.slice(0, 16);
  const suya = cuerpo.slice(21, 86);
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', suya, { name: 'ECDH', namedCurve: 'P-256' }, false, []) } as unknown as SubtleCryptoDeriveKeyAlgorithm, movil.privateKey, 256));
  const secreto = await hkdf(comun, auth, Buffer.concat([Buffer.from('WebPush: info\0'), Buffer.from(suscripcion.p256dh, 'base64url'), suya]), 32);
  const clave = await crypto.subtle.importKey('raw', await hkdf(secreto, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(secreto, salt, Buffer.from('Content-Encoding: nonce\0'), 12) }, clave, cuerpo.slice(86)));
  return JSON.parse(new TextDecoder().decode(claro.slice(0, -1)));
}

const INICIO = 1798369200;
const [linea, nombreLinea] = [...LINEAS][0]!;
const ids = [...PARADAS.keys()].slice(0, 4);
const nombre = (i: number) => PARADAS.get(ids[i]!)!;
// Sale en 20 min, a 5 min andando, y son 3 paradas cada 5 min.
const bus = { linea, viaje: 'v_1', fecha: '20261227', andar: 300, paradas: ids.map((id, i) => [id, INICIO + 1200 + i * 300] as [string, number]) };
const encargo = (cambios: object = {}) => ({ suscripcion, idioma: 'es', continuo: true, viaje: { buses: [bus] }, ...cambios });

/** Cloudflare de mentira: un objeto con su memoria y su despertador. */
class Nube {
  objetos = new Map<string, { objeto: { fetch(r: Request): Promise<Response>; alarm(): Promise<void> }; datos: Map<string, unknown>; alarma: number | null }>();
  entorno: Entorno;
  constructor(Clase: new (estado: DurableObjectState, entorno: Entorno) => { fetch(r: Request): Promise<Response>; alarm(): Promise<void> }) {
    const conseguir = (id: string) => {
      const ya = this.objetos.get(id);
      if (ya) return ya;
      const nuevo = { datos: new Map<string, unknown>(), alarma: null as number | null, objeto: null! as InstanceType<typeof Clase> };
      const storage = {
        get: async (k: string) => structuredClone(nuevo.datos.get(k)),
        put: async (k: string, v: unknown) => void nuevo.datos.set(k, structuredClone(v)),
        setAlarm: async (t: number) => void (nuevo.alarma = t),
        deleteAlarm: async () => void (nuevo.alarma = null),
        deleteAll: async () => nuevo.datos.clear(),
      };
      nuevo.objeto = new Clase({ storage } as unknown as DurableObjectState, this.entorno);
      this.objetos.set(id, nuevo);
      return nuevo;
    };
    this.entorno = {
      VAPID: vapid,
      SEGUIMIENTO: { idFromName: (id: string) => id, get: (id: string) => ({ fetch: (u: string, o: RequestInit) => conseguir(id).objeto.fetch(new Request(u, o)) }) } as unknown as DurableObjectNamespace,
    };
  }
  /** Deja pasar el tiempo hasta una hora, despertando a quien toque. */
  async hasta(hora: number) {
    for (;;) {
      const [siguiente] = [...this.objetos.values()].filter((o) => o.alarma !== null && o.alarma <= hora * 1000).sort((a, b) => a.alarma! - b.alarma!);
      if (!siguiente) break;
      vi.setSystemTime(Math.max(Date.now(), siguiente.alarma!));
      siguiente.alarma = null;
      await siguiente.objeto.alarm();
    }
    vi.setSystemTime(hora * 1000);
  }
}

let nube: Nube;
let pedir: (ruta: string, opciones?: RequestInit) => Promise<Response>;
let retraso: number | null; // null: el bus no sale en directo
let respuestaPush: number;
let recibidos: Awaited<ReturnType<typeof descifrar>>[];
let consultas: number;
let sinFuente: boolean;

beforeEach(async () => {
  retraso = null;
  respuestaPush = 201;
  recibidos = [];
  consultas = 0;
  sinFuente = false;
  vi.useFakeTimers({ now: INICIO * 1000, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string, opciones: RequestInit) => {
    if (url === suscripcion.endpoint) {
      if (respuestaPush === 201) recibidos.push(await descifrar(opciones.body as Uint8Array));
      return new Response(null, { status: respuestaPush });
    }
    if (url === FUENTES.salud) return Response.json({ last_poll: new Date().toISOString() });
    consultas++;
    if (sinFuente) return new Response(null, { status: 502 });
    const parada = bus.paradas.find(([id]) => url === FUENTES.llegadas(id))!;
    const viva = retraso !== null && parada[1] + retraso > Date.now() / 1000;
    return Response.json(viva ? [{ trip_id: bus.viaje, start_date: bus.fecha, line: '1', headsign: 'x', scheduled: parada[1], estimated: parada[1] + retraso!, bus: true }] : []);
  });
  vi.resetModules();
  const { default: worker, Seguimiento } = await import('./index.ts');
  nube = new Nube(Seguimiento as never);
  const atender = worker.fetch as unknown as (p: Request, e: Entorno) => Promise<Response>;
  pedir = (ruta, opciones) => atender(new Request(`https://busecitos.example${ruta}`, opciones), nube.entorno);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const empezar = async (cambios?: object) => {
  const r = await pedir('/api/viajes', { method: 'POST', body: JSON.stringify(encargo(cambios)) });
  expect(r.status).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const vacio = () => [...nube.objetos.values()].every((o) => o.datos.size === 0 && o.alarma === null);
const titulos = (solo = recibidos) => solo.map((a) => a.titulo);
const FIN = INICIO + 1200 + 900;

describe('seguir un viaje', () => {
  it('en Android: una notificación que cambia sola, suena solo en lo importante y se borra al llegar', async () => {
    retraso = 0;
    await empezar();
    await nube.hasta(FIN + 60);
    expect(titulos(recibidos.filter((a) => a.suena))).toEqual(['Sal ya hacia la parada', 'Tu bus llega en 3 min', `Prepárate para bajar: ${nombre(3)}`]);
    const calladas = titulos(recibidos.filter((a) => !a.suena));
    expect(calladas[0]).toMatch(new RegExp(`^Línea ${nombreLinea} a las \\d\\d:\\d\\d$`));
    expect(calladas).toEqual(expect.arrayContaining(['Quedan 3 paradas', 'Quedan 2 paradas', 'Has llegado']));
    expect(recibidos.at(-1)).toMatchObject({ titulo: 'Has llegado', suena: false, parar: '' });
    expect(recibidos.length).toBeLessThan(12); // no una por minuto
    expect(vacio()).toBe(true);
  });

  it('en iPhone: solo los momentos importantes, cada uno una vez, y en gallego si toca', async () => {
    retraso = 0;
    await empezar({ continuo: false, idioma: 'gl' });
    await nube.hasta(FIN + 60);
    expect(titulos()).toEqual(['Sae xa cara á parada', 'O teu bus chega en 3 min', `Prepárate para baixar: ${nombre(3)}`]);
    expect(vacio()).toBe(true);
  });

  it('con el bus retrasado, todo se retrasa', async () => {
    retraso = 300;
    await empezar({ continuo: false });
    await nube.hasta(INICIO + 1200);
    expect(titulos()).toEqual(['Sal ya hacia la parada']);
    await nube.hasta(INICIO + 1200 + 130);
    expect(titulos()).toHaveLength(2);
    await nube.hasta(FIN + 100);
    expect(titulos()).toHaveLength(2);
    await nube.hasta(FIN + 400);
    expect(titulos()).toHaveLength(3);
  });

  it('con el bus adelantado, avisa antes', async () => {
    retraso = -240;
    await empezar({ continuo: false });
    await nube.hasta(INICIO + 1200 - 240 - 170);
    expect(titulos()).toEqual(['Sal ya hacia la parada', 'Tu bus llega en 3 min']);
  });

  it('si el bus desaparece del directo lo dice, y sigue con el horario', async () => {
    retraso = 0;
    await empezar({ continuo: false });
    await nube.hasta(INICIO + 900);
    retraso = null;
    await nube.hasta(FIN + 60);
    expect(titulos()).toEqual(['Sal ya hacia la parada', 'Tu bus llega en 3 min', `He perdido la pista de la línea ${nombreLinea}`, `Prepárate para bajar: ${nombre(3)}`]);
    expect(recibidos.at(-1)!.texto).toContain('Sin datos en directo');
  });

  it('sin directo desde el principio nunca dice "En directo"', async () => {
    await empezar();
    await nube.hasta(FIN + 60);
    expect(recibidos.length).toBeGreaterThan(5);
    expect(recibidos.some((a) => a.texto.includes('En directo'))).toBe(false);
  });

  it('con la suscripción caducada lo borra todo', async () => {
    respuestaPush = 410;
    await empezar();
    await nube.hasta(INICIO + 10);
    expect(vacio()).toBe(true);
  });

  it('si el envío falla un momento, lo repite', async () => {
    retraso = 0;
    await empezar({ continuo: false });
    respuestaPush = 500;
    await nube.hasta(INICIO + 850);
    respuestaPush = 201;
    await nube.hasta(INICIO + 900);
    expect(titulos()).toEqual(['Sal ya hacia la parada']);
  });

  it('si es la fuente la que se cae, no culpa al bus', async () => {
    retraso = 0;
    await empezar({ continuo: false });
    await nube.hasta(INICIO + 900);
    sinFuente = true;
    await nube.hasta(INICIO + 1400);
    expect(titulos()).toContain('No hay datos en directo. Sigo con el horario');
    expect(titulos().join()).not.toContain('He perdido la pista');
  });

  it('si el servidor de notificaciones lo rechaza cinco veces seguidas, lo borra todo', async () => {
    respuestaPush = 403;
    await empezar();
    await nube.hasta(INICIO + 10);
    expect(vacio()).toBe(false);
    await nube.hasta(INICIO + 1200);
    expect(vacio()).toBe(true);
  });

  it('un error inesperado no lo deja a medias: se vuelve a intentar y, pasada la hora, se borra', async () => {
    retraso = 0;
    await empezar({ continuo: false });
    const { datos } = [...nube.objetos.values()][0]!;
    const bueno = datos.get('viaje') as object;
    datos.set('viaje', { ...bueno, viaje: {} });
    await nube.hasta(INICIO + 700);
    expect(vacio()).toBe(false);
    datos.set('viaje', bueno);
    await nube.hasta(INICIO + 950);
    expect(titulos()).toEqual(['Sal ya hacia la parada']);
    datos.set('viaje', { ...bueno, viaje: {} });
    await nube.hasta(FIN + 1900);
    expect(vacio()).toBe(true);
  });

  it('duerme hasta que falta poco: no consulta la fuente antes de tiempo', async () => {
    const tarde = { ...bus, paradas: bus.paradas.map(([id, h]) => [id, h + 5400]) };
    await empezar({ continuo: false, viaje: { buses: [tarde] } });
    await nube.hasta(INICIO + 5400);
    expect(consultas).toBe(0);
  });

  it('se puede dejar de seguir, callar, y preguntar si sigue', async () => {
    retraso = 0;
    const id = await empezar();
    await nube.hasta(INICIO + 5);
    expect(recibidos).toHaveLength(1);
    expect(recibidos[0]!.id).toBe(id);
    expect((await pedir(`/api/viajes/${id}/silencio`, { method: 'POST' })).status).toBe(200);
    await nube.hasta(INICIO + 1300);
    expect(recibidos.slice(1).every((a) => a.suena)).toBe(true);
    expect(await (await pedir(`/api/viajes/${id}`)).json()).toEqual({ sigue: true });
    await pedir(`/api/viajes/${id}`, { method: 'DELETE' });
    expect(await (await pedir(`/api/viajes/${id}`)).json()).toEqual({ sigue: false });
    expect(vacio()).toBe(true);
  });

  it('un viaje nuevo sustituye al anterior del mismo móvil', async () => {
    expect(await empezar()).toBe(await empezar());
    expect(nube.objetos.size).toBe(1);
  });
});

describe('lo que no se acepta', () => {
  it.each([
    ['otro servidor', { suscripcion: { ...suscripcion, endpoint: 'https://example.com/x' } }],
    ['un servidor que se le parece', { suscripcion: { ...suscripcion, endpoint: 'https://fcm.googleapis.com.example.com/x' } }],
    ['sin cifrar', { suscripcion: { ...suscripcion, endpoint: 'http://fcm.googleapis.com/x' } }],
    ['claves cortas', { suscripcion: { ...suscripcion, auth: 'abc' } }],
    ['clave inventada', { suscripcion: { ...suscripcion, p256dh: b64(new Uint8Array(65).fill(4)) } }],
    ['sin buses', { viaje: { buses: [] } }],
    ['cuatro buses', { viaje: { buses: [bus, bus, bus, bus] } }],
    ['parada que no existe', { viaje: { buses: [{ ...bus, paradas: [['x', INICIO], ['y', INICIO + 60]] }] } }],
    ['línea que no existe', { viaje: { buses: [{ ...bus, linea: 'x' }] } }],
    ['horas desordenadas', { viaje: { buses: [{ ...bus, paradas: [...bus.paradas].reverse() }] } }],
    ['viaje de mañana', { viaje: { buses: [{ ...bus, paradas: bus.paradas.map(([id, h]) => [id, h + 86400]) }] } }],
    ['viaje terminado', { viaje: { buses: [{ ...bus, paradas: bus.paradas.map(([id, h]) => [id, h - 5000]) }] } }],
    ['otro idioma', { idioma: 'fr' }],
    ['demasiado grande', { relleno: 'x'.repeat(20_000) }],
  ])('%s', async (_, cambios) => {
    expect((await pedir('/api/viajes', { method: 'POST', body: JSON.stringify(encargo(cambios)) })).status).toBe(400);
    expect(nube.objetos.size).toBe(0);
  });

  it('desde la página de otra web, ni empezar ni parar ni callar', async () => {
    const desde = (Origin: string) => ({ method: 'POST', headers: { Origin }, body: JSON.stringify(encargo()) });
    for (const otra of ['https://example.com', 'null', 'http://localhost.example.com']) expect((await pedir('/api/viajes', desde(otra))).status).toBe(403);
    expect(nube.objetos.size).toBe(0);
    const r = await pedir('/api/viajes', desde('https://busecitos.example'));
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: string };
    expect((await pedir(`/api/viajes/${id}`, { method: 'DELETE', headers: { Origin: 'https://example.com' } })).status).toBe(403);
    expect((await pedir(`/api/viajes/${id}/silencio`, desde('https://example.com'))).status).toBe(403);
    expect((await pedir('/api/viajes', desde('http://localhost:8787'))).status).toBe(201);
  });

  it('JSON roto, rutas y métodos que no tocan', async () => {
    expect((await pedir('/api/viajes', { method: 'POST', body: '{' })).status).toBe(400);
    expect((await pedir('/api/viajes', { method: 'POST', body: 'null' })).status).toBe(400);
    expect((await pedir('/api/viajes')).status).toBe(405);
    expect((await pedir('/api/viajes/abc', { method: 'DELETE' })).status).toBe(404);
    expect((await pedir('/api/viajesx')).status).toBe(404);
  });

  it('sin la clave de los avisos responde 503', async () => {
    delete nube.entorno.VAPID;
    expect((await pedir('/api/viajes/clave')).status).toBe(503);
  });

  it('la clave que se da es solo la pública', async () => {
    expect(await (await pedir('/api/viajes/clave')).json()).toEqual({ clave: vapid.split('.')[0] });
  });
});

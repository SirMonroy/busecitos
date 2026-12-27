import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FUENTES, USER_AGENT } from '../config.ts';
import { leerLlegadas } from '../core/llegadas.ts';
import llegadasSenra from '../fixtures/llegadas-000599.json' with { type: 'json' };
import salud from '../fixtures/salud.json' with { type: 'json' };

const SENRA = '000599';
const CLINICO = '000278';
const AHORA = Date.parse(salud.last_poll) + 2_000;

type Respuesta = () => Response | Promise<Response>;
const json = (dato: unknown, status = 200): Respuesta => () => Response.json(dato, { status });

/** Una fuente que no contesta hasta que se corta la petición, como hace fetch de verdad. */
const nuncaResponde = (_url: string, { signal }: RequestInit) =>
  new Promise<Response>((_, fallar) => signal!.addEventListener('abort', () => fallar(signal!.reason)));

let fuente: { llegadas: Respuesta | typeof nuncaResponde; salud: Respuesta | typeof nuncaResponde };
const fetchFalso = vi.fn(async (url: string, opciones: RequestInit) => (url === FUENTES.salud ? fuente.salud : fuente.llegadas)(url, opciones));
let pedir: (ruta: string, opciones?: RequestInit) => Promise<Response>;

const llamadas = (url: string) => fetchFalso.mock.calls.filter(([u]) => u === url).length;

beforeEach(async () => {
  fuente = { llegadas: json(llegadasSenra), salud: json(salud) };
  fetchFalso.mockClear();
  vi.stubGlobal('fetch', fetchFalso);
  vi.useFakeTimers({ now: AHORA, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.resetModules(); // cada prueba, con la memoria del Worker vacía
  const { default: worker } = await import('./index.ts');
  const atender = worker.fetch as unknown as (peticion: Request) => Promise<Response>;
  pedir = (ruta, opciones) => atender(new Request(`https://busecitos.example${ruta}`, opciones));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function esperarSinDirecto(r: Response) {
  expect(r.status).toBe(502);
  expect(r.headers.get('Cache-Control')).toBe('no-store');
  expect(await r.json()).toEqual({ error: 'sin_directo' });
}

describe('GET /api/llegadas/:stopId', () => {
  it('da las llegadas y la edad de los datos', async () => {
    const r = await pedir(`/api/llegadas/${SENRA}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(await r.json()).toEqual({ edad: 2, llegadas: leerLlegadas(llegadasSenra) });
  });

  it('se identifica ante la fuente y pide a Cloudflare que guarde 10 s lo que esté bien', async () => {
    await pedir(`/api/llegadas/${SENRA}`);
    expect(fetchFalso.mock.calls.map(([url]) => url).sort()).toEqual([FUENTES.llegadas(SENRA), FUENTES.salud].sort());
    for (const [, opciones] of fetchFalso.mock.calls) {
      expect(opciones).toMatchObject({
        headers: { 'User-Agent': USER_AGENT },
        cf: { cacheTtl: 10, cacheEverything: true, cacheTtlByStatus: { '300-599': -1 } },
      });
    }
  });

  it('una parada sin buses da una lista vacía, no un error', async () => {
    fuente.llegadas = json([]);
    const r = await pedir(`/api/llegadas/${SENRA}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ edad: 2, llegadas: [] });
  });

  it('con last_poll viejo responde igual y lo dice en la edad', async () => {
    fuente.salud = json({ ...salud, last_poll: '2026-12-27T11:47:40+01:00' });
    expect(await (await pedir(`/api/llegadas/${SENRA}`)).json()).toMatchObject({ edad: 600 });
  });

  it('la edad nunca es negativa, aunque el reloj de la fuente vaya adelantado', async () => {
    vi.setSystemTime(AHORA - 10_000);
    expect(await (await pedir(`/api/llegadas/${SENRA}`)).json()).toMatchObject({ edad: 0 });
  });
});

describe('si la fuente falla', () => {
  it.each(['llegadas', 'salud'] as const)('%s tarda más de 5 s', async (cual) => {
    const corte = new AbortController();
    const limite = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(corte.signal);
    fuente[cual] = nuncaResponde;
    const r = pedir(`/api/llegadas/${SENRA}`);
    corte.abort(new DOMException('tarda demasiado', 'TimeoutError'));
    await esperarSinDirecto(await r);
    expect(limite).toHaveBeenCalledWith(5_000);
  });

  it.each([
    ['llegadas con error 500', { llegadas: json([], 500) }],
    ['llegadas con error 404', { llegadas: json([], 404) }],
    ['llegadas sin conexión', { llegadas: () => Promise.reject(new TypeError('sin conexión')) }],
    ['llegadas con JSON roto', { llegadas: () => new Response('[{"trip_id": "0000') }],
    ['llegadas con otra forma', { llegadas: json([{ trip_id: 'x' }]) }],
    ['/health caído', { salud: json(salud, 503) }],
    ['/health con JSON roto', { salud: () => new Response('<html>') }],
    ['/health sin last_poll', { salud: json({ ...salud, last_poll: null }) }],
    ['/health vacío', { salud: json(null) }],
  ] satisfies [string, Partial<typeof fuente>][])('%s', async (_, cambios) => {
    Object.assign(fuente, cambios);
    await esperarSinDirecto(await pedir(`/api/llegadas/${SENRA}`));
  });
});

describe('caché', () => {
  it('dos peticiones seguidas solo llaman una vez a la fuente, y la edad sigue contando', async () => {
    await pedir(`/api/llegadas/${SENRA}`);
    vi.setSystemTime(AHORA + 9_000);
    expect(await (await pedir(`/api/llegadas/${SENRA}`)).json()).toMatchObject({ edad: 11 });
    expect(llamadas(FUENTES.llegadas(SENRA))).toBe(1);
    expect(llamadas(FUENTES.salud)).toBe(1);
  });

  it('a los 10 s vuelve a preguntar', async () => {
    await pedir(`/api/llegadas/${SENRA}`);
    vi.setSystemTime(AHORA + 10_000);
    await pedir(`/api/llegadas/${SENRA}`);
    expect(llamadas(FUENTES.llegadas(SENRA))).toBe(2);
    expect(llamadas(FUENTES.salud)).toBe(2);
  });

  it('cada parada tiene su copia; /health es común', async () => {
    await pedir(`/api/llegadas/${SENRA}`);
    fuente.llegadas = json([]);
    expect(await (await pedir(`/api/llegadas/${CLINICO}`)).json()).toMatchObject({ llegadas: [] });
    expect(llamadas(FUENTES.llegadas(CLINICO))).toBe(1);
    expect(llamadas(FUENTES.salud)).toBe(1);
  });

  it('no guarda los errores', async () => {
    fuente.llegadas = json([], 500);
    await esperarSinDirecto(await pedir(`/api/llegadas/${SENRA}`));
    fuente.llegadas = json(llegadasSenra);
    expect((await pedir(`/api/llegadas/${SENRA}`)).status).toBe(200);
  });
});

describe('GET /api/buses', () => {
  const posiciones = { entity: [{ id: 'bus-1', vehicle: { trip: { tripId: '000003_030012_1652', routeId: '000003' }, position: { latitude: 42.87, longitude: -8.57, bearing: 90 }, timestamp: String(AHORA / 1000 - 12) } }] };

  it('da los buses con la edad de su posición, y dos móviles seguidos gastan una consulta', async () => {
    fuente.llegadas = json(posiciones);
    for (let i = 0; i < 2; i++) {
      const r = await pedir('/api/buses');
      expect(await r.json()).toEqual({ buses: [{ id: 'bus-1', viaje: '000003_030012_1652', linea: '000003', lat: 42.87, lon: -8.57, rumbo: 90, edad: 12 }] });
    }
    expect(llamadas(FUENTES.posiciones)).toBe(1);
  });

  it('si la fuente falla o cambia de formato, lo dice', async () => {
    for (const mala of [json({}, 500), json({ otra: 'cosa' }), () => new Response('{"entity":[')]) {
      fuente.llegadas = mala;
      await esperarSinDirecto(await pedir('/api/buses'));
    }
  });
});

describe('peticiones que no llegan a la fuente', () => {
  afterEach(() => expect(fetchFalso).not.toHaveBeenCalled());

  it.each([
    ['parada inexistente', '/api/llegadas/999999'],
    ['parada sin los ceros', '/api/llegadas/599'],
    ['sin parada', '/api/llegadas/'],
    ['una URL', '/api/llegadas/https://example.com/x'],
    ['una URL codificada', '/api/llegadas/https%3A%2F%2Fexample.com%2Fx'],
    ['subir de carpeta', `/api/llegadas/..%2F${SENRA}`],
    ['algo detrás de la parada', `/api/llegadas/${SENRA}/otra`],
    ['otra ruta', '/api/otra'],
  ])('404: %s', async (_, ruta) => {
    const r = await pedir(ruta);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'no_encontrado' });
  });

  it.each(['POST', 'PUT', 'DELETE', 'HEAD'])('405: %s', async (method) => {
    const r = await pedir(`/api/llegadas/${SENRA}`, { method });
    expect(r.status).toBe(405);
    expect(r.headers.get('Allow')).toBe('GET');
  });
});

describe('GET /api/direcciones', () => {
  // Respuestas reales del 27-12-2026, sin los campos que no se usan.
  const portal = { id: '12.15.G15_150780411571', type: 'portal', address: 'RUA FRANCO 20, Santiago de Compostela', portalNumber: 20, lat: 42.878396612136726, lng: -8.545262311027374 };
  const calle = { id: '150780000291', type: 'callejero', address: 'RUA HORREO (DO), Santiago de Compostela', lat: 0, lng: 0 };
  const cartociudad = (respuesta: Respuesta) => fetchFalso.mockImplementation(async () => respuesta());

  it('busca solo en Santiago y da lo justo', async () => {
    cartociudad(json([portal, calle, { ...portal, lat: 40.4, lng: -3.7 }, { id: 3 }, null]));
    const r = await pedir('/api/direcciones?q=calle%20del%20franco%2020');
    expect(await r.json()).toEqual([
      { id: portal.id, tipo: 'portal', portal: 20, nombre: 'RUA FRANCO 20', punto: { lat: portal.lat, lon: portal.lng } },
      { id: calle.id, tipo: 'callejero', portal: 0, nombre: 'RUA HORREO (DO)', punto: null },
    ]);
    const url = new URL(fetchFalso.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe(FUENTES.direcciones);
    expect(url.searchParams.get('municipio_filter')).toBe('Santiago de Compostela');
    expect(url.searchParams.get('q')).toBe('franco 20');
  });
  it('si el número no existe, prueba con la calle entera', async () => {
    fetchFalso.mockImplementation(async (url) => Response.json(new URL(url).searchParams.get('q') === 'Hórreo' ? [calle] : []));
    expect(await (await pedir(`/api/direcciones?q=${encodeURIComponent('Rúa do Hórreo, 20')}`)).json()).toHaveLength(1);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });
  it('da el punto de una calle', async () => {
    cartociudad(json({ ...calle, lat: 42.88, lng: -8.55 }));
    expect(await (await pedir('/api/direcciones?id=150780000291&tipo=callejero&portal=0')).json()).toEqual({ lat: 42.88, lon: -8.55 });
    cartociudad(json(calle));
    expect((await pedir('/api/direcciones?id=150780000291&tipo=callejero')).status).toBe(404);
  });
  it('no acepta cualquier cosa', async () => {
    for (const q of ['', '?q=ab', `?q=${'a'.repeat(101)}`, '?id=../x&tipo=portal', '?id=1&tipo=a/b', '?id=1&tipo=portal&portal=x']) {
      expect((await pedir(`/api/direcciones${q}`)).status).toBe(400);
    }
    expect((await pedir('/api/direcciones?q=hola', { method: 'POST' })).status).toBe(405);
    expect(fetchFalso).not.toHaveBeenCalled();
  });
  it('si CartoCiudad falla o cambia de formato, lo dice', async () => {
    for (const mala of [json({}, 500), json({ error: 1 }), () => new Response('<html>')]) {
      cartociudad(mala);
      expect((await pedir('/api/direcciones?q=calle')).status).toBe(502);
    }
  });
});

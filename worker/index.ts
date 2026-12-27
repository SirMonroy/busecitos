import horario from '../app/public/datos/horario.json' with { type: 'json' };
import { FUENTES, USER_AGENT } from '../config.ts';
import { intentosDeCalle, leerDirecciones, leerPunto } from '../core/lugares.ts';
import { leerBuses, type RespuestaBuses } from '../core/buses.ts';
import { leerLlegadas, type RespuestaLlegadas } from '../core/llegadas.ts';

const ESPERA = 5_000;
const CACHE = 10; // segundos

const PARADAS = new Set(horario.paradas.map(([id]) => id));

// Copias en la memoria de este Worker, una por dirección. Hay una dirección por parada más /health, así que no
// crece sin límite. Se guardan los datos y no la petición en curso: en Workers, una petición no puede esperar
// por la conexión de otra.
const copias = new Map<string, { dato: unknown; caduca: number }>();

/** Pide un JSON a la fuente y lo comprueba con leer(). Solo guarda copia de lo que está bien. */
async function pedir<T>(url: string, leer: (dato: unknown) => T): Promise<T> {
  const copia = copias.get(url);
  if (copia && Date.now() < copia.caduca) return copia.dato as T;

  const r = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(ESPERA),
    // La copia de Cloudflare la comparten los Workers de una misma ciudad. cacheTtl guardaría también los
    // errores; el -1 lo evita.
    cf: { cacheTtl: CACHE, cacheEverything: true, cacheTtlByStatus: { '300-599': -1 } },
  });
  if (!r.ok) throw new Error(`la fuente responde ${r.status}`);
  const dato = leer(await r.json());
  copias.set(url, { dato, caduca: Date.now() + CACHE * 1000 });
  return dato;
}

/** Cuándo consultó la fuente a los buses por última vez, en milisegundos. */
function leerUltimaConsulta(dato: unknown): number {
  const { last_poll } = (dato ?? {}) as { last_poll?: unknown };
  const instante = typeof last_poll === 'string' ? Date.parse(last_poll) : NaN;
  if (Number.isNaN(instante)) throw new Error('/health sin last_poll');
  return instante;
}

const responder = (dato: unknown, status = 200, cabeceras: Record<string, string> = {}) =>
  Response.json(dato, { status, headers: { 'Cache-Control': 'no-store', ...cabeceras } });

async function llegadas(stopId: string): Promise<Response> {
  try {
    const [lista, ultimaConsulta] = await Promise.all([
      pedir(FUENTES.llegadas(stopId), leerLlegadas),
      pedir(FUENTES.salud, leerUltimaConsulta),
    ]);
    const edad = Math.max(0, Math.round((Date.now() - ultimaConsulta) / 1000));
    return responder({ edad, llegadas: lista } satisfies RespuestaLlegadas);
  } catch (e) {
    console.error('Sin directo:', e instanceof Error ? e.message : e);
    return responder({ error: 'sin_directo' }, 502);
  }
}

const FILTRO = { limit: '8', municipio_filter: 'Santiago de Compostela', no_process: 'municipio,poblacion,provincia,comunidad autonoma,expendeduria' };

/** Pregunta a CartoCiudad. No se guarda copia ni se apunta lo que se busca. */
async function preguntar(url: string, datos: Record<string, string>): Promise<unknown> {
  const r = await fetch(`${url}?${new URLSearchParams(datos)}`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(ESPERA) });
  if (!r.ok) throw new Error(`CartoCiudad responde ${r.status}`);
  return r.json();
}

/** ?q=texto busca direcciones; ?id=...&tipo=...&portal=... da el punto de una de ellas. */
async function direcciones(datos: URLSearchParams): Promise<Response> {
  const q = datos.get('q')?.trim() ?? '';
  const id = datos.get('id') ?? '';
  const tipo = datos.get('tipo') ?? '';
  const portal = datos.get('portal') ?? '0';
  try {
    if (id) {
      if (!/^[\w.-]{1,60}$/.test(id) || !/^[\w-]{1,30}$/.test(tipo) || !/^\d{1,5}$/.test(portal)) return responder({ error: 'peticion_no_valida' }, 400);
      const punto = leerPunto(await preguntar(FUENTES.direccion, { id, type: tipo, ...(portal !== '0' && { portal }) }));
      return punto ? responder(punto) : responder({ error: 'no_encontrado' }, 404);
    }
    if (q.length < 3 || q.length > 100) return responder({ error: 'peticion_no_valida' }, 400);
    for (const intento of intentosDeCalle(q)) {
      const lista = leerDirecciones(await preguntar(FUENTES.direcciones, { ...FILTRO, q: intento }));
      if (lista.length) return responder(lista);
    }
    return responder([]);
  } catch (e) {
    console.error('Sin direcciones:', e instanceof Error ? e.message : e);
    return responder({ error: 'sin_direcciones' }, 502);
  }
}

/** Dónde está cada bus. Es una sola consulta a la fuente para todos los móviles. */
async function buses(): Promise<Response> {
  try {
    const lista = await pedir(FUENTES.posiciones, leerBuses);
    const ahora = Date.now() / 1000;
    return responder({ buses: lista.map(({ hora, ...bus }) => ({ ...bus, edad: Math.max(0, Math.round(ahora - hora)) })) } satisfies RespuestaBuses);
  } catch (e) {
    console.error('Sin buses:', e instanceof Error ? e.message : e);
    return responder({ error: 'sin_directo' }, 502);
  }
}

export default {
  async fetch(peticion): Promise<Response> {
    const { pathname, searchParams } = new URL(peticion.url);
    const stopId = /^\/api\/llegadas\/([^/]+)$/.exec(pathname)?.[1];
    const esDireccion = pathname === '/api/direcciones';
    const esBuses = pathname === '/api/buses';
    if (stopId === undefined && !esDireccion && !esBuses) return responder({ error: 'no_encontrado' }, 404);
    if (peticion.method !== 'GET') return responder({ error: 'metodo_no_permitido' }, 405, { Allow: 'GET' });
    if (esBuses) return buses();
    if (stopId === undefined) return direcciones(searchParams);
    if (!PARADAS.has(stopId)) return responder({ error: 'no_encontrado' }, 404);
    return llegadas(stopId);
  },
} satisfies ExportedHandler;

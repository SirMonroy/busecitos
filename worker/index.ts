import horario from '../app/public/datos/horario.json' with { type: 'json' };
import { FUENTES, USER_AGENT } from '../config.ts';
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

export default {
  async fetch(peticion): Promise<Response> {
    const stopId = /^\/api\/llegadas\/([^/]+)$/.exec(new URL(peticion.url).pathname)?.[1];
    if (stopId === undefined) return responder({ error: 'no_encontrado' }, 404);
    if (peticion.method !== 'GET') return responder({ error: 'metodo_no_permitido' }, 405, { Allow: 'GET' });
    if (!PARADAS.has(stopId)) return responder({ error: 'no_encontrado' }, 404);
    return llegadas(stopId);
  },
} satisfies ExportedHandler;

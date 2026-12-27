// Lo que se pide a los servidores de fuera, con su copia.
import { FUENTES, USER_AGENT } from '../config.ts';
import { leerLlegadas, type RespuestaLlegadas } from '../core/llegadas.ts';

export const ESPERA = 5_000;
const CACHE = 10; // segundos

// Copias en la memoria de este Worker, una por dirección. Hay una dirección por parada más /health, así que no
// crece sin límite. Se guardan los datos y no la petición en curso: en Workers, una petición no puede esperar
// por la conexión de otra.
const copias = new Map<string, { dato: unknown; caduca: number }>();

/** Pide un JSON a la fuente y lo comprueba con leer(). Solo guarda copia de lo que está bien. */
export async function pedir<T>(url: string, leer: (dato: unknown) => T): Promise<T> {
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

/** Llegadas de una parada y la edad de los datos. Falla si la fuente no responde bien. */
export async function pedirLlegadas(stopId: string): Promise<RespuestaLlegadas> {
  const [llegadas, ultimaConsulta] = await Promise.all([
    pedir(FUENTES.llegadas(stopId), leerLlegadas),
    pedir(FUENTES.salud, leerUltimaConsulta),
  ]);
  return { edad: Math.max(0, Math.round((Date.now() - ultimaConsulta) / 1000)), llegadas };
}

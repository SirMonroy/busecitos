import { FUENTES, USER_AGENT } from '../config.ts';
import { leerBuses, type RespuestaBuses } from '../core/buses.ts';
import { intentosDeCalle, leerDirecciones, leerPunto } from '../core/lugares.ts';
import { ESPERA, pedir, pedirLlegadas } from './fuente.ts';
import { PARADAS } from './horario.ts';
import { responder } from './responder.ts';
import { atenderViajes, type Entorno } from './viajes.ts';

export { Seguimiento } from './seguimiento.ts';

async function llegadas(stopId: string): Promise<Response> {
  try {
    return responder(await pedirLlegadas(stopId));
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
  } catch {
    // Sin apuntar nada: el registro no debe tener ni rastro de lo que se busca.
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
  async fetch(peticion, entorno): Promise<Response> {
    const { pathname, searchParams } = new URL(peticion.url);
    if (/^\/api\/viajes(\/|$)/.test(pathname)) return atenderViajes(peticion, pathname, entorno);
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
} satisfies ExportedHandler<Entorno>;

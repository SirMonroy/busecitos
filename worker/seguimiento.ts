// Un Durable Object es un trocito de servidor con memoria propia y despertador. Aquí hay uno por cada móvil que sigue
// un viaje: guarda la suscripción y los buses, se despierta con "alarm", mira por dónde van y avisa. Al terminar lo
// borra todo.
import es from '../app/i18n/es.json' with { type: 'json' };
import gl from '../app/i18n/gl.json' with { type: 'json' };
import type { Llegada } from '../core/llegadas.ts';
import {
  bajaEn, describir, momentos, paradasQueMirar, ponerAlDia, proximaRevision, situacion, type Momento, type Retrasos, type Situacion,
} from '../core/seguimiento.ts';
import { rellenar } from '../core/textos.ts';
import { pedirLlegadas } from './fuente.ts';
import { LINEAS, PARADAS } from './horario.ts';
import { enviar, firmar, type Firma } from './push.ts';
import type { Encargo, Entorno } from './viajes.ts';

/** Lo que recibe el móvil (app/public/avisos-sw.js). */
export interface Aviso {
  id: string;
  titulo: string;
  texto: string;
  suena: boolean; // false: cambia la notificación que ya hay, sin sonar
  parar: string; // texto del botón; vacío cuando ya ha terminado
}

interface Estado extends Encargo {
  id: string;
  caduca: number;
  retrasos: Retrasos;
  avisados: string[]; // "llega 0", "baja 1"...
  ultimo: string; // lo último enseñado, para no repetirlo
  firma: Firma;
  rechazos?: number; // seguidos
}

const TEXTOS = { es, gl };
const MARGEN = 1800; // después de la hora de llegada, por si va con mucho retraso
const REINTENTO = 30_000; // ms, si algo falla al despertar
const RECHAZOS_MAXIMOS = 5; // seguidos: ese móvil ya no nos quiere
const VIEJO = 60; // segundos: más viejo que esto ya no es "en directo"

export class Seguimiento implements DurableObject {
  // Sin "private readonly" en los parámetros: eso no es JavaScript, y Node ejecuta estos archivos tal cual.
  #memoria: DurableObjectStorage;
  #vapid: string;
  constructor(estado: DurableObjectState, entorno: Entorno) {
    this.#memoria = estado.storage;
    this.#vapid = entorno.VAPID ?? '';
  }

  async fetch(peticion: Request): Promise<Response> {
    if (peticion.method === 'GET') return Response.json({ sigue: (await this.#memoria.get('viaje')) !== undefined });
    if (peticion.method === 'DELETE') await this.#borrar();
    else if (peticion.method === 'PATCH') {
      const e = await this.#memoria.get<Estado>('viaje');
      if (e) await this.#memoria.put('viaje', { ...e, continuo: false });
    } else {
      const encargo = (await peticion.json()) as Encargo & { id: string };
      const ahora = Date.now() / 1000;
      const bus = situacion(encargo.viaje, [], ahora).bus;
      await this.#memoria.put('viaje', {
        ...encargo,
        caduca: bajaEn(encargo.viaje.buses.at(-1)!)[1] + MARGEN,
        retrasos: encargo.viaje.buses.map(() => null),
        // Lo que ya toca ahora se está viendo en la app: no hace falta avisarlo.
        avisados: momentos(encargo.viaje, [], ahora).map((m) => `${m} ${bus}`),
        ultimo: '',
        firma: await firmar(this.#vapid, encargo.suscripcion.endpoint, ahora),
      } satisfies Estado);
      await this.#memoria.setAlarm(encargo.continuo ? Date.now() : proximaRevision(encargo.viaje, [], ahora) * 1000);
    }
    return Response.json({});
  }

  /** Pase lo que pase, o queda otro despertador puesto o no queda nada guardado. */
  async alarm(): Promise<void> {
    try {
      await this.#revisar();
    } catch (error) {
      console.error('Seguimiento:', error instanceof Error ? error.message : error);
      const e = await this.#memoria.get<Estado>('viaje');
      if (!e) return;
      if (e.caduca > Date.now() / 1000) await this.#memoria.setAlarm(Date.now() + REINTENTO); // sin "caduca" también se borra
      else await this.#borrar();
    }
  }

  async #revisar(): Promise<void> {
    const e = await this.#memoria.get<Estado>('viaje');
    if (!e) return;
    const llegadas = await mirar(paradasQueMirar(e.viaje, situacion(e.viaje, e.retrasos, Date.now() / 1000)));
    const ahora = Date.now() / 1000;
    const retrasos = ponerAlDia(e.viaje, e.retrasos, (id) => llegadas.get(id) ?? null, ahora);
    const s = situacion(e.viaje, retrasos, ahora);
    const tocan = momentos(e.viaje, retrasos, ahora).map((m) => [m, `${m} ${s.bus}`] as const);
    const nuevo = tocan.find(([, clave]) => !e.avisados.includes(clave));
    const [momento, clave] = nuevo ?? [];
    const aviso = redactar(e, s, momento ?? null, ahora, llegadas.size > 0);
    const contenido = `${aviso.titulo}|${aviso.texto}`;

    let avisados = e.avisados;
    let ultimo = e.ultimo;
    let rechazos = e.rechazos ?? 0;
    if (momento || (e.continuo && contenido !== ultimo)) {
      // En el iPhone "has llegado" no aporta nada: ya se le avisó de que bajase.
      const resultado = momento === 'fin' && !e.continuo ? 'bien' : await enviar(e.suscripcion, e.firma, aviso, momento ? 300 : 60);
      rechazos = resultado === 'rechazada' ? rechazos + 1 : 0;
      if (resultado === 'caducada' || rechazos >= RECHAZOS_MAXIMOS) return this.#borrar();
      if (resultado === 'bien') {
        ultimo = contenido;
        if (clave) avisados = [...avisados, clave];
      } // si ha fallado, se repite en la siguiente vuelta
    }

    const terminado = (s.fase === 'fin' || s.fase === 'perdido') && avisados.includes(`${s.fase} ${s.bus}`);
    if (terminado || ahora > e.caduca) return this.#borrar();

    // Mientras se enviaba puede haber llegado "dejar de seguir", otro viaje o "sin actualizaciones".
    const actual = await this.#memoria.get<Estado>('viaje');
    if (!actual || actual.caduca !== e.caduca || actual.viaje.buses[0]!.viaje !== e.viaje.buses[0]!.viaje) return;
    await this.#memoria.put('viaje', { ...actual, retrasos, avisados, ultimo, rechazos } satisfies Estado);
    await this.#memoria.setAlarm(Math.max(proximaRevision(e.viaje, retrasos, ahora) * 1000, Date.now() + 1000));
  }

  async #borrar(): Promise<void> {
    await this.#memoria.deleteAlarm();
    await this.#memoria.deleteAll();
  }
}

/** Llegadas en directo de unas paradas. Las que fallan o son viejas no salen. */
async function mirar(paradas: string[]): Promise<Map<string, Llegada[]>> {
  const bien = new Map<string, Llegada[]>();
  await Promise.all(
    [...new Set(paradas)].map(async (id) => {
      try {
        const { edad, llegadas } = await pedirLlegadas(id);
        if (edad <= VIEJO) bien.set(id, llegadas);
      } catch (error) {
        console.error('Sin directo:', error instanceof Error ? error.message : error);
      }
    }),
  );
  return bien;
}

function redactar(e: Estado, s: Situacion, momento: Momento | null, ahora: number, hayDirecto: boolean): Aviso {
  const { viaje: textos, comun } = TEXTOS[e.idioma];
  const linea = (id: string) => LINEAS.get(id) ?? '';
  const parada = (id: string) => PARADAS.get(id) ?? id;
  const partes = describir(e.viaje, s, linea, parada);
  const titulo = rellenar(textos[partes.titulo[0]], partes.titulo[1]);
  const texto = rellenar(textos[partes.texto[0]], partes.texto[1]);
  const fuente = { directo: comun.directo, 'sin-directo': comun.sin_directo, horario: comun.previsto }[s.fuente];
  const acabado = s.fase === 'fin' || s.fase === 'perdido';
  const base = { id: e.id, suena: momento !== null && momento !== 'fin', parar: acabado ? '' : textos.parar };
  const conFuente = acabado ? texto : `${texto} · ${fuente}`;
  if (!momento || momento === 'fin' || momento === 'perdido') return { ...base, titulo, texto: conFuente };
  const siguiente = e.viaje.buses[s.bus + 1];
  const datos = {
    linea: linea(e.viaje.buses[s.bus]!.linea),
    parada: parada(bajaEn(e.viaje.buses[s.bus]!)[0]),
    siguiente: siguiente ? linea(siguiente.linea) : '',
    n: Math.max(1, Math.round((s.hora - ahora) / 60)),
  };
  return { ...base, titulo: rellenar(momento === 'pista' && !hayDirecto ? textos.aviso_sin_directo : textos[`aviso_${momento}`], datos), texto: `${titulo}. ${conFuente}` };
}

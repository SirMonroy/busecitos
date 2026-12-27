import { pasosDelDia, proximasSalidas, type Indice, type Paso } from './horario.ts';
import type { Linea } from './tipos.ts';

/** Una llegada según el tiempo real, ya comprobada. */
export interface Llegada {
  viaje: string; // trip_id
  fecha: string; // AAAAMMDD
  destino: string;
  prevista: number; // segundos Unix
  estimada: number;
  bus: boolean; // false: aún no ha salido y no tiene bus asignado
}

/** Lo que responde /api/llegadas/:stopId. */
export interface RespuestaLlegadas {
  edad: number; // segundos desde la última consulta a los buses
  llegadas: Llegada[];
}

/** Un bus por venir, tal como se enseña. */
export interface Proximo {
  clave: string;
  linea: Linea;
  destino: string;
  hora: number; // estimada si va en directo; si no, la del horario
  directo: boolean;
}

// Con el directo funcionando, un viaje que ya salió y no aparece en él es que ya pasó por la parada (o no
// circula). Se dejan unos minutos por si el bus sigue en la cabecera sin que la fuente lo haya reconocido.
const MARGEN_SALIDA = 300;
// Un bus que debía llegar hace más de esto ya no está.
const MARGEN_PASADO = 30;

const esTexto = (x: unknown): x is string => typeof x === 'string' && x !== '';
const esHora = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Comprueba la respuesta de la fuente. Si no tiene la forma esperada, falla: es mejor que enseñar datos rotos. */
export function leerLlegadas(dato: unknown): Llegada[] {
  if (!Array.isArray(dato)) throw new Error('las llegadas no son una lista');
  return dato.map((x: Record<string, unknown> | null) => {
    const { trip_id, start_date, headsign, scheduled, estimated, bus } = x ?? {};
    if (!esTexto(trip_id) || !esTexto(start_date) || !esTexto(headsign) || !esHora(scheduled) || !esHora(estimated) || typeof bus !== 'boolean') {
      throw new Error('llegada incompleta');
    }
    return { viaje: trip_id, fecha: start_date, destino: headsign, prevista: scheduled, estimada: estimated, bus };
  });
}

const claveDe = (fecha: string, viaje: string, hora: number) => `${fecha}_${viaje}_${hora}`;

const MISMA_HORA = 60; // segundos entre la hora prevista de la fuente y la nuestra para que sea el mismo viaje
const OTRA_HORA = 600; // con el mismo número de viaje se admite más: puede haber cambiado un poco

const partesDe = (viaje: string) => viaje.split('_');

/** Si dos viajes van por el mismo sitio: misma línea, y el mismo trayecto o el mismo destino. */
export function mismoCamino(a: { viaje: string; destino?: string }, b: { viaje: string; destino?: string }): boolean {
  const [lineaA, trayectoA] = partesDe(a.viaje);
  const [lineaB, trayectoB] = partesDe(b.viaje);
  if (lineaA !== lineaB) return false;
  if (trayectoA === trayectoB) return true;
  // La fuente trae destinos cortados ("Puerto de") y con otras mayúsculas.
  const [x, y] = [a.destino?.trim().toLowerCase(), b.destino?.trim().toLowerCase()];
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x));
}

/**
 * Qué paso del horario es cada llegada. Lo normal es que coincida el número de viaje, pero la fuente los cambia con
 * cada horario, a veces horas antes de que tengamos el nuevo: entonces vale el de la misma línea, camino y hora. Sin
 * esto el mismo bus saldría dos veces, una en directo y otra previsto. Cada paso se usa una sola vez.
 */
function casar(indice: Indice, stopId: string, directo: Llegada[]): Map<Llegada, Paso> {
  const casadas = new Map<Llegada, Paso>();
  const usados = new Set<Paso>();
  const vuelta = (margen: number, vale: (l: Llegada, p: Paso) => boolean) => {
    for (const l of directo) {
      if (casadas.has(l)) continue;
      const lejos = (p: Paso) => Math.abs(p.hora - l.prevista);
      // Un bus circular pasa dos veces por su cabecera en el mismo viaje: la hora prevista dice cuál es.
      const [paso] = pasosDelDia(indice, stopId, l.fecha)
        .filter((p) => !usados.has(p) && lejos(p) <= margen && vale(l, p))
        .sort((a, b) => lejos(a) - lejos(b));
      if (!paso) continue;
      casadas.set(l, paso);
      usados.add(paso);
    }
  };
  const mismoNumero = (l: Llegada, p: Paso) => p.viaje === l.viaje;
  vuelta(MISMA_HORA, mismoNumero);
  vuelta(MISMA_HORA, mismoCamino);
  vuelta(OTRA_HORA, mismoNumero);
  return casadas;
}

const previsto = (p: Paso): Proximo => ({
  clave: claveDe(p.fecha, p.viaje, p.hora), linea: p.linea, destino: p.destino, hora: p.hora, directo: false,
});

/** Próximos buses de una parada. Con directo = null (caído o sin conexión) usa solo el horario. */
export function proximos(indice: Indice, stopId: string, ahora: number, directo: Llegada[] | null, maximo = 12): Proximo[] {
  if (!directo) return proximasSalidas(indice, stopId, ahora, maximo).map(previsto);

  const vistos = new Set<string>();
  const lista: Proximo[] = [];
  const pasos = casar(indice, stopId, directo);
  for (const l of directo) {
    const paso = pasos.get(l);
    const clave = claveDe(l.fecha, paso?.viaje ?? l.viaje, paso?.hora ?? l.prevista);
    vistos.add(clave);
    // Un viaje que no está en nuestro horario (puede haber cambiado hoy) se enseña con lo que diga la fuente.
    const linea = paso?.linea ?? indice.horario.lineas.find(({ id }) => id === partesDe(l.viaje)[0]);
    if (!linea || paso?.final) continue;
    // Sin bus vale la hora del horario, salvo que ya haya pasado: entonces, la que calcula la fuente.
    const hora = l.bus || l.prevista < ahora ? l.estimada : l.prevista;
    if (hora < ahora - MARGEN_PASADO) continue;
    lista.push({ clave, linea, destino: paso?.destino ?? l.destino, hora, directo: l.bus });
  }
  for (const p of proximasSalidas(indice, stopId, ahora, maximo + directo.length + 20)) {
    if (p.salida > ahora - MARGEN_SALIDA && !vistos.has(claveDe(p.fecha, p.viaje, p.hora))) lista.push(previsto(p));
  }
  return lista.sort((a, b) => a.hora - b.hora).slice(0, maximo);
}

/**
 * Minutos que faltan; 0 es "ya". Redondea al más cercano: la fuente ya adelanta las predicciones de 2 a 5 min
 * para que nadie pierda el bus, y truncar añadiría otro margen encima.
 */
export function minutosHasta(hora: number, ahora: number): number {
  return Math.max(0, Math.round((hora - ahora) / 60));
}

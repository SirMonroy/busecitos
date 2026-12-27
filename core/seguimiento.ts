// Seguir un viaje ya elegido: en qué punto está y qué toca avisar. Lo usan la app (la burbuja) y el servidor
// (las notificaciones), para que los dos digan siempre lo mismo.
import { horaCorta } from './fechas.ts';
import type { Indice } from './horario.ts';
import type { Llegada } from './llegadas.ts';
import { ANTELACION, horaEnDirecto, transbordoPeligra, type Opcion } from './planificador.ts';
import { recorridoDe } from './recorrido.ts';

export interface BusSeguido {
  linea: string; // id
  viaje: string; // trip_id
  fecha: string;
  andar: number; // segundos andando hasta la parada en la que se sube
  paradas: [id: string, hora: number][]; // de la de subir a la de bajar, con la hora del horario
}

/** Lo justo para seguirlo: ni el origen ni el destino, que no salen del móvil. */
export interface ViajeSeguido {
  buses: BusSeguido[];
}

/** Lo que se retrasa un bus (o se adelanta, si es negativo) y cuándo se supo por última vez. */
export interface Retraso {
  segundos: number;
  visto: number;
}
export type Retrasos = (Retraso | null)[]; // uno por bus; null: nunca se le ha visto en directo

export interface Situacion {
  fase: 'esperar' | 'abordo' | 'perdido' | 'fin'; // perdido: el bus del transbordo ha salido antes de llegar a él
  bus: number; // posición en viaje.buses
  hora: number; // cuándo pasa a recogerte o, ya en él, cuándo te bajas
  quedan: number; // paradas hasta bajar, contando esa
  fuente: 'directo' | 'sin-directo' | 'horario'; // sin-directo: se le veía y ya no
}

export const DURACION_MAXIMA = 3 * 3600; // un viaje que acaba más tarde aún no se puede seguir
const SIN_NOTICIAS = 120; // más de esto sin ver el bus ya no es "en directo"
const MARGEN_SALIR = 120; // para no llegar a la parada a la vez que el bus
const LLEGA = 180;
const BAJA = 120; // por tiempo y no por paradas: al aeropuerto, la última puede quedar a un buen rato
const PRONTO = 600; // desde cuándo se mira el bus en directo
const CADA = 30;

/** null si no hay buses, si ya ha terminado, si falta demasiado o si algún viaje no está en el horario. */
export function viajeDe(indice: Indice, opcion: Opcion, ahora: number): ViajeSeguido | null {
  if (opcion.llega <= ahora || opcion.llega > ahora + DURACION_MAXIMA) return null;
  const buses: BusSeguido[] = [];
  let andar = 0;
  for (const t of opcion.tramos) {
    if (t.tipo === 'andar') {
      andar = t.llega - t.sale;
      continue;
    }
    const r = recorridoDe(indice, `${t.fecha}_${t.viaje}_${t.sale}`, t.sube[0]);
    const fin = r?.paradas.findIndex((p, i) => i > r.aqui && p.parada[0] === t.baja[0] && p.hora === t.llega) ?? -1;
    if (!r || fin < 0) return null;
    buses.push({ linea: t.linea.id, viaje: t.viaje, fecha: t.fecha, andar, paradas: r.paradas.slice(r.aqui, fin + 1).map((p) => [p.parada[0], p.hora]) });
    andar = 0;
  }
  return buses.length && situacion({ buses }, [], ahora).fase !== 'fin' ? { buses } : null;
}

export const subeEn = (b: BusSeguido) => b.paradas[0]!;
export const bajaEn = (b: BusSeguido) => b.paradas.at(-1)!;

export function situacion({ buses }: ViajeSeguido, retrasos: Retrasos, ahora: number): Situacion {
  let libre = -Infinity; // cuándo se baja del anterior
  for (const [i, b] of buses.entries()) {
    const visto = retrasos[i];
    const r = visto?.segundos ?? 0;
    const fuente = !visto ? 'horario' : ahora - visto.visto <= SIN_NOTICIAS ? 'directo' : 'sin-directo';
    const sube = subeEn(b)[1] + r;
    const baja = bajaEn(b)[1] + r;
    const comun = { bus: i, fuente, quedan: b.paradas.length - 1 } as const;
    if (sube < libre) return { ...comun, fase: 'perdido', hora: sube };
    if (ahora < sube) return { ...comun, fase: 'esperar', hora: sube };
    if (ahora < baja) return { ...comun, fase: 'abordo', hora: baja, quedan: b.paradas.filter(([, h], n) => n > 0 && h + r > ahora).length };
    libre = baja;
  }
  return { fase: 'fin', bus: buses.length - 1, hora: libre, quedan: 0, fuente: 'horario' };
}

/** Paradas cuyas llegadas hay que mirar ahora. */
export function paradasQueMirar({ buses }: ViajeSeguido, s: Situacion): string[] {
  const actual = buses[s.bus]!;
  if (s.fase === 'esperar') return [subeEn(actual)[0], bajaEn(actual)[0]];
  if (s.fase !== 'abordo') return [];
  const siguiente = buses[s.bus + 1];
  return [bajaEn(actual)[0], ...(siguiente ? [subeEn(siguiente)[0]] : [])];
}

/** Los retrasos con lo que se acaba de saber. Si un bus ya no sale, se conserva lo último que se supo de él. */
export function ponerAlDia({ buses }: ViajeSeguido, retrasos: Retrasos, llegadas: (stopId: string) => Llegada[] | null, ahora: number): Retrasos {
  return buses.map((b, i) => {
    for (const [id, hora] of [subeEn(b), bajaEn(b)]) {
      const estimada = horaEnDirecto(llegadas(id), b, hora);
      if (estimada !== null) return { segundos: estimada - hora, visto: ahora };
    }
    return retrasos[i] ?? null;
  });
}

export type Momento = 'perdido' | 'fin' | 'baja' | 'llega' | 'sal' | 'peligra' | 'pista';

/** Lo que merece un aviso ahora mismo, lo más importante primero. Cada uno se manda una vez por bus. */
export function momentos(viaje: ViajeSeguido, retrasos: Retrasos, ahora: number): Momento[] {
  const s = situacion(viaje, retrasos, ahora);
  const { andar } = viaje.buses[s.bus]!;
  if (s.fase === 'perdido' || s.fase === 'fin') return [s.fase];
  const lista: Momento[] = [];
  if (s.fase === 'abordo') {
    if (s.hora - ahora <= BAJA) lista.push('baja');
    const siguiente = viaje.buses[s.bus + 1];
    // Con el horario solo, el transbordo ya se eligió con margen.
    if (siguiente && (retrasos[s.bus] || retrasos[s.bus + 1]) && transbordoPeligra(s.hora, siguiente.andar, subeEn(siguiente)[1] + (retrasos[s.bus + 1]?.segundos ?? 0))) lista.push('peligra');
  } else {
    if (s.hora - ahora <= LLEGA) lista.push('llega');
    if (s.bus === 0 && andar > 0 && s.hora - andar - MARGEN_SALIR <= ahora) lista.push('sal');
  }
  if (s.fuente === 'sin-directo') lista.push('pista');
  return lista;
}

/** Minutos para salir de casa, con la misma cuenta que "Ir a"; 0 es "sal ya". null si no hay que ir a ningún sitio o ya se debería estar en camino. */
export function saleEn({ buses }: ViajeSeguido, s: Situacion, ahora: number): number | null {
  const { andar } = buses[s.bus]!;
  if (s.fase !== 'esperar' || s.bus > 0 || andar <= 0) return null;
  const salir = s.hora - andar - ANTELACION;
  if (ahora > salir + 60) return null;
  if (s.hora - andar - MARGEN_SALIR <= ahora) return 0; // cuando suena el aviso
  return Math.max(1, Math.floor(salir / 60) - Math.floor(ahora / 60));
}

/** Cuándo volver a mirar: cada 30 s, o antes si justo entonces cambia algo. Con mucho tiempo por delante, se duerme. */
export function proximaRevision(viaje: ViajeSeguido, retrasos: Retrasos, ahora: number): number {
  const s = situacion(viaje, retrasos, ahora);
  const b = viaje.buses[s.bus]!;
  const salir = s.hora - b.andar - MARGEN_SALIR;
  if (s.fase === 'esperar' && s.bus === 0) {
    const despertar = Math.min(s.hora, salir) - PRONTO;
    if (despertar > ahora + CADA) return despertar;
  }
  const r = retrasos[s.bus]?.segundos ?? 0;
  const cambios = s.fase === 'esperar' ? [s.hora, s.hora - LLEGA, salir] : [s.hora - BAJA, ...b.paradas.map(([, h]) => h + r)];
  return Math.min(ahora + CADA, ...cambios.filter((c) => c > ahora));
}

type Texto = readonly [clave: 'esperar' | 'queda_una' | 'quedan' | 'perdido' | 'fin' | 'sube' | 'baja' | 'otra_ruta' | 'fin_en', datos: Record<string, string | number>];

/** Lo que se lee: un título y una línea debajo. Las claves son de la sección "viaje" de los textos. */
export function describir({ buses }: ViajeSeguido, s: Situacion, linea: (id: string) => string, parada: (id: string) => string): { titulo: Texto; texto: Texto } {
  const b = buses[s.bus]!;
  const hora = horaCorta(s.hora);
  const donde = { linea: linea(b.linea), hora };
  switch (s.fase) {
    case 'esperar':
      return { titulo: ['esperar', donde], texto: ['sube', { parada: parada(subeEn(b)[0]) }] };
    case 'abordo':
      return { titulo: [s.quedan === 1 ? 'queda_una' : 'quedan', { n: s.quedan }], texto: ['baja', { parada: parada(bajaEn(b)[0]), hora }] };
    case 'perdido':
      return { titulo: ['perdido', donde], texto: ['otra_ruta', {}] };
    case 'fin':
      return { titulo: ['fin', {}], texto: ['fin_en', { parada: parada(bajaEn(b)[0]) }] };
  }
}

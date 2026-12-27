// Cómo llegar de un punto a otro. Es el algoritmo RAPTOR: va por rondas, y la ronda n encuentra todo lo que se
// alcanza con n buses. Cada parada guarda las mejores formas de llegar a ella, comparando la hora y lo que se
// anda ("hasta 15 minutos andando" es del viaje entero, no de cada tramo).
//
// Para "llegar a las" se usa lo mismo con el tiempo al revés: se sale del destino y los buses circulan marcha
// atrás, con las horas en negativo. Al terminar se le da la vuelta al resultado.
import { aInstante, enMadrid, sumarDias } from './fechas.ts';
import { serviciosActivos } from './horario.ts';
import { mismoCamino, type Llegada } from './llegadas.ts';
import { metros } from './paradas.ts';
import type { Horario, Linea, Parada } from './tipos.ts';

const RODEO = 1.3; // las calles no van en línea recta
const VELOCIDAD = 4.5 / 3.6; // m/s
const MAX_BUSES = 3;
const CAMBIO = 120; // para bajar de un bus y coger otro
export const ANTELACION = 60; // si hay que ir andando a la primera parada, para no llegar a la vez que el bus
const RADIO_CAMBIO = 500; // metros en línea recta entre las dos paradas de un transbordo
const MISMO_SITIO = 30; // metros
const PEOR = 45 * 60; // una alternativa que tarda esto más que la mejor ya no interesa
const AHORRO = 120; // menos andar tiene que notarse...
const MOLESTIA = 180; // lo que tiene que ahorrar cada transbordo de más...
const CAMBIO_ANDAR = 300; // ...si no evita andar al menos esto
const POCO = 120; // llegar esto más tarde da igual si...
const COMODO = 180; // ...se anda al menos esto menos
const ESPERA_LARGA = 45 * 60; // en un transbordo: antes de proponerlo, se prueba a andar más
const ESPERA_ABSURDA = 3600; // solo se propone si no hay otra cosa
const ANDAR_AMPLIADO = 30 * 60;
const PRECIO = 3; // ...y no costar más de 3 minutos por cada minuto que se deja de andar

export interface Punto {
  lat: number;
  lon: number;
}

export interface Peticion {
  origen: Punto;
  destino: Punto;
  hora: number; // segundos Unix
  modo: 'salir' | 'llegar';
  andarMaximo: number; // segundos, en todo el viaje
}

export interface TramoAndando {
  tipo: 'andar';
  sale: number;
  llega: number;
  metros: number; // aproximados
}

export interface TramoBus {
  tipo: 'bus';
  linea: Linea;
  destino: string;
  viaje: string; // trip_id, para casarlo con el tiempo real
  fecha: string;
  sube: Parada;
  baja: Parada;
  sale: number;
  llega: number;
  paradas: number; // cuántas se recorren, contando la de bajar
}

export type Motivo = 'antes' | 'transbordos' | 'andar';

export interface Opcion {
  clave: string;
  sale: number;
  llega: number;
  andando: number; // segundos
  transbordos: number;
  tramos: (TramoAndando | TramoBus)[];
  motivos: Motivo[]; // por qué se propone
}

export interface Plan {
  estado: 'bien' | 'mismo-sitio';
  opciones: Opcion[]; // en bus, primero la que antes llega (o la que más tarde sale, con "llegar")
  andando: Opcion | null; // sin bus, si compensa o si no hay otra cosa
  ampliado: boolean; // la primera opción pide andar más de lo que se dijo: sin eso no hay ruta, o la espera es muy larga
}

/** Segundos andando entre dos puntos. Aproximado: ni cuestas ni calles. */
export const tiempoAndando = (m: number): number => Math.round((m * RODEO) / VELOCIDAD);

const entre = (a: Punto, b: Punto) => metros(a.lat, a.lon, b.lat, b.lon);
const puntoDe = (p: Parada): Punto => ({ lat: p[2], lon: p[3] });

/** Viajes con las mismas paradas y los mismos tiempos: ninguno adelanta a otro. */
interface Ruta {
  trayecto: number;
  paradas: number[];
  retrasos: number[]; // desde la salida hasta cada parada
  viajes: { salida: number; numero: number; fecha: string }[]; // en orden de salida
}

interface Vecina {
  parada: number;
  andar: number;
}

export interface Red {
  horario: Horario;
  vecinas: Vecina[][]; // paradas a las que se puede ir andando en un transbordo, incluida ella misma
  rutas: Map<string, Ruta[]>; // ya preparadas, por día y sentido del tiempo
}

export function crearRed(horario: Horario): Red {
  const vecinas = horario.paradas.map((a) =>
    horario.paradas.flatMap((b, parada) => {
      const m = entre(puntoDe(a), puntoDe(b));
      return m <= RADIO_CAMBIO ? [{ parada, andar: tiempoAndando(m) }] : [];
    }),
  );
  return { horario, vecinas, rutas: new Map() };
}

/** Pasa de hora de cartel a instante. Llamar a aInstante con cada viaje sería lento, y solo hace falta dos noches al año. */
function relojDe(fecha: string): (segundos: number) => number {
  const inicio = aInstante(fecha, 0);
  const normal = aInstante(sumarDias(fecha, 1), 43200) - inicio === 129600;
  return normal ? (s) => inicio + s : (s) => aInstante(fecha, s);
}

/** Los buses de ese día, el anterior y el siguiente. */
function rutasDe(red: Red, dia: string, alReves: boolean): Ruta[] {
  const clave = `${dia} ${alReves}`;
  const hechas = red.rutas.get(clave);
  if (hechas) return hechas;
  const { horario } = red;
  const rutas = new Map<string, Ruta>();
  for (const d of [-1, 0, 1]) {
    const fecha = sumarDias(dia, d);
    const activos = serviciosActivos(horario, fecha);
    const instante = relojDe(fecha);
    for (const g of horario.viajes) {
      if (!activos.has(g.servicio)) continue;
      const id = `${g.trayecto} ${g.perfil}`;
      let ruta = rutas.get(id);
      if (!ruta) {
        const { paradas } = horario.trayectos[g.trayecto]!;
        const retrasos = [0];
        for (const salto of horario.perfiles[g.perfil]!) retrasos.push(retrasos.at(-1)! + salto);
        const total = retrasos.at(-1)!;
        ruta = alReves
          ? { trayecto: g.trayecto, paradas: [...paradas].reverse(), retrasos: retrasos.map((r) => total - r).reverse(), viajes: [] }
          : { trayecto: g.trayecto, paradas, retrasos, viajes: [] };
        rutas.set(id, ruta);
      }
      const total = ruta.retrasos.at(-1)!;
      g.salidas.forEach((s, i) => ruta.viajes.push({ salida: alReves ? -instante(s) - total : instante(s), numero: g.numeros[i]!, fecha }));
    }
  }
  const lista = [...rutas.values()];
  for (const r of lista) r.viajes.sort((a, b) => a.salida - b.salida);
  if (red.rutas.size > 4) red.rutas.clear(); // si se prueban muchos días, no crece sin límite
  red.rutas.set(clave, lista);
  return lista;
}

/** Posición del primer viaje que pasa por la parada i a esa hora o después. */
function primerViaje({ viajes, retrasos }: Ruta, i: number, hora: number): number {
  const salida = hora - retrasos[i]!;
  let a = 0;
  let b = viajes.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (viajes[m]!.salida < salida) a = m + 1;
    else b = m;
  }
  return a;
}

interface Bus {
  ruta: Ruta;
  viaje: number;
  sube: number; // posiciones en ruta.paradas
  baja: number;
}

/** Una forma de estar en una parada, listo para subir a un bus. */
interface Etiqueta {
  hora: number;
  andar: number;
  bus: Bus | null; // null: desde el origen
  previa: Etiqueta | null;
}

const minutos = (s: number) => Math.ceil(s / 60);
const mejora = (a: { hora: number; andar: number }, b: { hora: number; andar: number }) => a.hora <= b.hora && minutos(a.andar) <= minutos(b.andar);

/** Añade a la lista si nada la supera, y quita lo que ella supera. */
function poner<T extends { hora: number; andar: number }>(lista: T[], nueva: T): boolean {
  if (lista.some((x) => mejora(x, nueva))) return false;
  let n = 0;
  for (const x of lista) if (!mejora(nueva, x)) lista[n++] = x;
  lista.length = n;
  lista.push(nueva);
  return true;
}

interface Acceso {
  parada: number;
  andar: number;
  espera: number;
}

interface Final {
  hora: number;
  andar: number;
  buses: Bus[];
}

function buscar(red: Red, rutas: Ruta[], hora: number, salidas: Acceso[], llegadas: Acceso[], andarMaximo: number): Final[] {
  const n = red.horario.paradas.length;
  const bolsas = () => Array.from({ length: n }, (): Etiqueta[] => []);
  const mejores = bolsas(); // de todas las rondas
  const bajadas = bolsas(); // al bajar del bus, antes de andar a otra parada
  const finales: Final[] = [];
  const enMeta: Final[] = []; // las no superadas, para descartar pronto
  const fin = new Map(llegadas.map((l) => [l.parada, l]));

  let listas = new Map<number, Etiqueta[]>(); // novedades de la ronda anterior
  for (const s of salidas) {
    const l: Etiqueta = { hora: hora + s.andar + s.espera, andar: s.andar, bus: null, previa: null };
    poner(mejores[s.parada]!, l);
    listas.set(s.parada, [l]);
  }

  for (let ronda = 1; ronda <= MAX_BUSES; ronda++) {
    const nuevas = new Map<number, Etiqueta[]>();
    for (const ruta of rutas) {
      const dentro: { hora: number; andar: number; sube: number; previa: Etiqueta }[] = []; // hora: número de viaje
      ruta.paradas.forEach((parada, i) => {
        for (const d of dentro) {
          const llega = ruta.viajes[d.hora]!.salida + ruta.retrasos[i]!;
          const aqui: Etiqueta = { hora: llega, andar: d.andar, bus: { ruta, viaje: d.hora, sube: d.sube, baja: i }, previa: d.previa };
          if (enMeta.some((f) => mejora(f, aqui)) || !poner(bajadas[parada]!, aqui)) continue;
          const f = fin.get(parada);
          if (f && d.andar + f.andar <= andarMaximo) {
            const final: Final = { hora: llega + f.andar + f.espera, andar: d.andar + f.andar, buses: busesDe(aqui) };
            if (poner(enMeta, final)) finales.push(final);
          }
          if (ronda === MAX_BUSES) continue;
          for (const v of red.vecinas[parada]!) {
            const andar = d.andar + v.andar;
            if (andar > andarMaximo) continue;
            const lista: Etiqueta = { ...aqui, hora: llega + CAMBIO + v.andar, andar };
            if (!poner(mejores[v.parada]!, lista)) continue;
            const ya = nuevas.get(v.parada);
            if (ya) poner(ya, lista);
            else nuevas.set(v.parada, [lista]);
          }
        }
        if (i === ruta.paradas.length - 1) return;
        for (const previa of listas.get(parada) ?? []) {
          const viaje = primerViaje(ruta, i, previa.hora);
          if (viaje < ruta.viajes.length) poner(dentro, { hora: viaje, andar: previa.andar, sube: i, previa });
        }
      });
    }
    listas = nuevas;
  }
  return finales;
}

function busesDe(l: Etiqueta): Bus[] {
  const buses: Bus[] = [];
  for (let x: Etiqueta | null = l; x?.bus; x = x.previa) buses.unshift(x.bus);
  return buses;
}

const pasa = (b: Bus, i: number) => b.ruta.viajes[b.viaje]!.salida + b.ruta.retrasos[i]!;
const paradaEn = (b: Bus, i: number) => b.ruta.paradas[i]!;

/**
 * Quita esperas inútiles: si el segundo bus no sale hasta las 11:00, no hace falta coger el primero a las 10:00
 * habiendo otro que también enlaza. Vale cualquier bus que haga ese mismo tramo.
 */
function ajustar(red: Red, rutas: Ruta[], buses: Bus[]): Bus[] {
  const lista = [...buses];
  for (let k = lista.length - 2; k >= 0; k--) {
    const actual = lista[k]!;
    const siguiente = lista[k + 1]!;
    const sube = paradaEn(actual, actual.sube);
    const baja = paradaEn(actual, actual.baja);
    const andar = red.vecinas[baja]!.find((v) => v.parada === paradaEn(siguiente, siguiente.sube))!.andar;
    const limite = pasa(siguiente, siguiente.sube) - CAMBIO - andar;
    for (const ruta of rutas) {
      ruta.paradas.forEach((p, i) => {
        if (p !== sube) return;
        const j = ruta.paradas.indexOf(baja, i + 1);
        if (j < 0) return;
        const viaje = primerViaje(ruta, j, limite + 1) - 1; // el último que llega a tiempo
        const otro: Bus = { ruta, viaje, sube: i, baja: j };
        if (viaje >= 0 && pasa(otro, i) > pasa(lista[k]!, lista[k]!.sube)) lista[k] = otro;
      });
    }
  }
  return lista;
}

function tramoAndando(m: number, sale: number): TramoAndando {
  return { tipo: 'andar', sale, llega: sale + tiempoAndando(m), metros: Math.round(m * RODEO) };
}

function crearOpcion(tramos: Opcion['tramos']): Opcion {
  const buses = tramos.filter((t) => t.tipo === 'bus');
  return {
    clave: buses.map((b) => `${b.fecha}_${b.viaje}_${b.sube[0]}_${b.baja[0]}`).join() || 'andando',
    sale: tramos[0]!.sale,
    llega: tramos.at(-1)!.llega,
    andando: tramos.reduce((s, t) => s + (t.tipo === 'andar' ? t.llega - t.sale : 0), 0),
    transbordos: Math.max(0, buses.length - 1),
    tramos,
    motivos: [],
  };
}

/** Convierte los buses encontrados, ya en su sentido normal, en tramos con sus horas. */
function montar(red: Red, origen: Punto, destino: Punto, buses: Bus[], alReves: boolean): Opcion {
  const { horario } = red;
  const tramosBus = buses.map((b): TramoBus => {
    const { fecha, numero } = b.ruta.viajes[b.viaje]!;
    const trayecto = horario.trayectos[b.ruta.trayecto]!;
    const linea = horario.lineas[trayecto.linea]!;
    const [sube, baja] = alReves ? [b.baja, b.sube] : [b.sube, b.baja];
    const hora = (i: number) => (alReves ? -pasa(b, i) : pasa(b, i));
    return {
      tipo: 'bus', linea, destino: trayecto.destino, viaje: `${linea.id}_${trayecto.id}_${numero}`, fecha,
      sube: horario.paradas[paradaEn(b, sube)]!, baja: horario.paradas[paradaEn(b, baja)]!,
      sale: hora(sube), llega: hora(baja), paradas: b.baja - b.sube,
    };
  });
  if (alReves) tramosBus.reverse();
  const tramos: Opcion['tramos'] = [];
  const primero = tramosBus[0]!;
  const ida = entre(origen, puntoDe(primero.sube));
  if (tiempoAndando(ida) > 0) tramos.push(tramoAndando(ida, primero.sale - ANTELACION - tiempoAndando(ida)));
  tramosBus.forEach((b, i) => {
    const anterior = tramosBus[i - 1];
    if (anterior && anterior.baja[0] !== b.sube[0]) tramos.push(tramoAndando(entre(puntoDe(anterior.baja), puntoDe(b.sube)), anterior.llega));
    tramos.push(b);
  });
  const ultimo = tramosBus.at(-1)!;
  const vuelta = entre(puntoDe(ultimo.baja), destino);
  if (tiempoAndando(vuelta) > 0) tramos.push(tramoAndando(vuelta, ultimo.llega));
  return crearOpcion(tramos);
}

/** Lo que nadie haría: bajar de un bus para volver a coger la misma línea. */
const repiteLinea = ({ tramos }: Opcion) => {
  const lineas = tramos.flatMap((t) => (t.tipo === 'bus' ? [t.linea.id] : []));
  return lineas.some((l, i) => l === lineas[i - 1]);
};

/** Lo más que se espera de pie entre dos buses. Antes del primero se espera en casa. */
export const esperaMayor = ({ tramos }: Opcion): number =>
  Math.max(0, ...tramos.map((t, i) => (tramos.slice(0, i).some((x) => x.tipo === 'bus') ? t.sale - tramos[i - 1]!.llega : 0)));

/** De todas, como mucho tres: la que llega antes, la de menos transbordos y la de menos andar. */
function elegir(todas: Opcion[], modo: Peticion['modo'], aPie: Opcion, andarMaximo: number): Opcion[] {
  // Lo que se tarda desde la hora pedida (o hasta ella).
  const coste = (o: Opcion) => (modo === 'salir' ? o.llega : -o.sale);
  const dura = (o: Opcion) => o.llega - o.sale;
  // Un bus tiene que ahorrar algo frente a ir andando: pasos siempre, y tiempo si se está dispuesto a andarlo.
  const sensatas = todas.filter((o) => o.andando < aPie.andando - AHORRO && (aPie.andando > andarMaximo || dura(o) < aPie.andando));
  const sinRepetir = sensatas.filter((o) => !repiteLinea(o));
  const conocidas = sinRepetir.length ? sinRepetir : sensatas;
  const sinPlanton = conocidas.filter((o) => esperaMayor(o) <= ESPERA_ABSURDA);
  const validas = sinPlanton.length ? sinPlanton : conocidas;
  // Bajarse antes y andar para ganar unos segundos: mejor seguir en el bus hasta la puerta.
  const masComoda = (q: Opcion, o: Opcion) =>
    o.andando - q.andando >= COMODO && q.transbordos <= o.transbordos && coste(q) <= coste(o) + POCO && dura(q) <= dura(o) + PRECIO * (o.andando - q.andando);
  const orden = validas
    // Un transbordo de más tiene que ahorrar un rato, o bastante de andar.
    .filter((o) => !validas.some((q) => q.transbordos < o.transbordos && q.andando <= o.andando + CAMBIO_ANDAR && coste(q) <= coste(o) + MOLESTIA * (o.transbordos - q.transbordos)))
    .filter((o) => !validas.some((q) => masComoda(q, o)))
    .sort((a, b) => coste(a) - coste(b) || a.transbordos - b.transbordos || a.andando - b.andando || dura(a) - dura(b));
  const mejor = orden[0];
  if (!mejor) return [];
  const utiles = orden.filter((o) => coste(o) <= coste(mejor) + PEOR);
  const menosCambios = utiles.reduce((a, b) => (b.transbordos < a.transbordos ? b : a));
  const deMas = (o: Opcion) => Math.max(coste(o) - coste(mejor), dura(o) - dura(mejor)) + MOLESTIA * Math.max(0, o.transbordos - mejor.transbordos);
  const menosAndar = utiles
    .filter((o) => mejor.andando - o.andando >= AHORRO && deMas(o) <= PRECIO * (mejor.andando - o.andando))
    .reduce((a, b) => (b.andando < a.andando ? b : a), mejor);
  const elegidas = new Set([mejor, menosCambios, menosAndar]);
  if (elegidas.size > 1) {
    // Con una sola no hay nada que comparar.
    mejor.motivos.push('antes');
    if (menosCambios !== mejor) menosCambios.motivos.push('transbordos');
    if (menosAndar !== mejor) menosAndar.motivos.push('andar');
  }
  return utiles.filter((o) => elegidas.has(o));
}

export function planificar(red: Red, peticion: Peticion): Plan {
  const plan = calcular(red, peticion);
  if (plan.estado !== 'bien' || peticion.andarMaximo >= ANDAR_AMPLIADO) return plan;
  const signo = peticion.modo === 'salir' ? 1 : -1;
  const mejor = plan.opciones[0];
  // Con el tiempo de cara o al revés, cuánto se tarda en salir desde la hora pedida (o cuánto se llega antes).
  const hueco = (o: Opcion) => (peticion.modo === 'salir' ? o.sale - peticion.hora : peticion.hora - o.llega);
  if (mejor && Math.max(esperaMayor(mejor), hueco(mejor)) <= ESPERA_LARGA) return plan;
  // De noche, andar un poco más puede ahorrar horas en la estación, o ser la única forma de volver hoy.
  const [otra] = calcular(red, { ...peticion, andarMaximo: ANDAR_AMPLIADO }).opciones;
  if (!otra || otra.andando <= peticion.andarMaximo) return plan;
  const coste = (o: Opcion) => signo * (peticion.modo === 'salir' ? o.llega : o.sale);
  if (mejor && coste(mejor) - coste(otra) < ESPERA_LARGA) return plan;
  // La que respeta lo pedido se queda detrás, por si de verdad no se puede andar más.
  const detras: Opcion[] = mejor ? [{ ...mejor, motivos: ['andar'] }] : [];
  return { ...plan, opciones: [{ ...otra, motivos: mejor ? ['antes'] : [] }, ...detras], ampliado: true };
}

function calcular(red: Red, { origen, destino, hora, modo, andarMaximo }: Peticion): Plan {
  const directo = entre(origen, destino);
  if (directo < MISMO_SITIO) return { estado: 'mismo-sitio', opciones: [], andando: null, ampliado: false };

  const alReves = modo === 'llegar';
  const rutas = rutasDe(red, enMadrid(hora).fecha, alReves);
  const accesos = (p: Punto, espera: number): Acceso[] =>
    red.horario.paradas.flatMap((parada, i) => {
      const andar = tiempoAndando(entre(p, puntoDe(parada)));
      return andar <= andarMaximo ? [{ parada: i, andar, espera: andar > 0 ? espera : 0 }] : [];
    });
  const subir = accesos(origen, ANTELACION);
  const bajar = accesos(destino, 0);
  const finales = alReves ? buscar(red, rutas, -hora, bajar, subir, andarMaximo) : buscar(red, rutas, hora, subir, bajar, andarMaximo);
  const tiempo = tiempoAndando(directo);
  const aPie = crearOpcion([tramoAndando(directo, modo === 'salir' ? hora : hora - tiempo)]);
  const todas = finales.map((f) => montar(red, origen, destino, ajustar(red, rutas, f.buses), alReves));
  const opciones = elegir(todas, modo, aPie, andarMaximo);

  const mejor = opciones[0];
  const compensa = !mejor || tiempo <= andarMaximo || (modo === 'salir' ? aPie.llega <= mejor.llega : aPie.sale >= mejor.sale);
  return { estado: 'bien', opciones, andando: compensa ? aPie : null, ampliado: false };
}

/**
 * Hora en directo de un bus en una de sus paradas; null si aún no tiene bus o la fuente no lo trae. Si la fuente ha
 * cambiado los números de viaje, vale el que va por el mismo camino a la misma hora.
 */
export function horaEnDirecto(llegadas: Llegada[] | null, bus: Pick<TramoBus, 'viaje' | 'fecha'> & { destino?: string }, prevista: number): number | null {
  const lejos = (l: Llegada) => Math.abs(l.prevista - prevista);
  // Una circular pasa dos veces por su cabecera: vale la más parecida.
  const suyas = (llegadas ?? []).filter((l) => l.bus && l.fecha === bus.fecha && lejos(l) < 600).sort((a, b) => lejos(a) - lejos(b));
  const mismoNumero = (l: Llegada) => l.viaje === bus.viaje;
  const mejor = suyas.find((l) => mismoNumero(l) && lejos(l) <= 60) ?? suyas.find((l) => mismoCamino(l, bus) && lejos(l) <= 60) ?? suyas.find(mismoNumero);
  return mejor?.estimada ?? null;
}

/** Si, con lo que se sabe ahora, queda menos de un minuto para cambiar de bus, sin contar lo que se anda. */
export function transbordoPeligra(llega: number, andar: number, sale: number): boolean {
  return sale - llega - andar < 60;
}

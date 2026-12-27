import { enZona } from '../core/lugares.ts';
import type { Horario } from '../core/tipos.ts';
import { comprimir, type PuntoTrazado, type Trazados } from '../core/trazados.ts';
import { leerCsv } from './csv.ts';

const TOLERANCIA = 4; // metros que se puede apartar la línea simplificada de la original

/** Quita los puntos que casi no cambian el dibujo (Douglas-Peucker). */
export function simplificarTrazado(puntos: PuntoTrazado[], tolerancia = TOLERANCIA): PuntoTrazado[] {
  if (puntos.length < 3) return puntos;
  const [latA] = puntos[0]!;
  const metros = (p: PuntoTrazado) => [p[1] * 111_320 * Math.cos((latA * Math.PI) / 180), p[0] * 111_320] as const;
  const quedan = new Set([0, puntos.length - 1]);
  const tramos: [number, number][] = [[0, puntos.length - 1]];
  while (tramos.length) {
    const [a, b] = tramos.pop()!;
    const [ax, ay] = metros(puntos[a]!);
    const [bx, by] = metros(puntos[b]!);
    const largo2 = (bx - ax) ** 2 + (by - ay) ** 2;
    let peor = 0;
    let cual = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = metros(puntos[i]!);
      const t = largo2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / largo2)) : 0;
      const lejos = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
      if (lejos > peor) [peor, cual] = [lejos, i];
    }
    if (peor <= tolerancia) continue;
    quedan.add(cual);
    tramos.push([a, cual], [cual, b]);
  }
  return puntos.filter((_, i) => quedan.has(i));
}

const PASO = 10; // metros entre las muestras con las que se comparan dos recorridos
const CERCA = 20; // metros: más juntos que esto, van por la misma calle
const RECIENTE = 60; // metros recién dibujados que no cuentan: siempre están cerca

/**
 * Une los trayectos de una línea quitando lo repetido: la vuelta por la misma calle y las variantes. En el mapa se
 * dibujan transparentes, y dos trazos encima se verían más oscuros.
 */
export function sinRepetir(trayectos: PuntoTrazado[][]): PuntoTrazado[][] {
  const aqui = (([lat]) => ({ y: 111_320, x: 111_320 * Math.cos((lat * Math.PI) / 180) }))(trayectos[0]![0]!);
  const hechos = new Map<string, { x: number; y: number; cual: number; metros: number }[]>(); // por casillas de CERCA x CERCA
  const casilla = (x: number, y: number) => [Math.floor(x / CERCA), Math.floor(y / CERCA)] as const;
  const repetido = (x: number, y: number, cual: number, metros: number) => {
    const [cx, cy] = casilla(x, y);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++)
        for (const h of hechos.get(`${i} ${j}`) ?? [])
          if (!(h.cual === cual && metros - h.metros < RECIENTE) && Math.hypot(h.x - x, h.y - y) < CERCA) return true;
    return false;
  };

  const tramos: PuntoTrazado[][] = [];
  trayectos.forEach((puntos, cual) => {
    // Muestras cada PASO metros, sin perder las esquinas.
    const muestras: { punto: PuntoTrazado; x: number; y: number; metros: number }[] = [];
    let metros = 0;
    puntos.forEach((p, i) => {
      const antes = puntos[Math.max(0, i - 1)]!;
      const largo = Math.hypot((p[0] - antes[0]) * aqui.y, (p[1] - antes[1]) * aqui.x);
      const partes = Math.max(1, Math.ceil(largo / PASO));
      for (let k = i ? 1 : partes; k <= partes; k++) {
        const punto: PuntoTrazado = [antes[0] + ((p[0] - antes[0]) * k) / partes, antes[1] + ((p[1] - antes[1]) * k) / partes];
        muestras.push({ punto, x: punto[1] * aqui.x, y: punto[0] * aqui.y, metros: metros + (largo * k) / partes });
      }
      metros += largo;
    });
    const nuevas = muestras.map((m) => {
      const nueva = !repetido(m.x, m.y, cual, m.metros);
      if (nueva) {
        const clave = casilla(m.x, m.y).join(' ');
        hechos.set(clave, [...(hechos.get(clave) ?? []), { x: m.x, y: m.y, cual, metros: m.metros }]);
      }
      return nueva;
    });
    for (let i = 0; i < nuevas.length; i++) {
      if (!nuevas[i]) continue;
      const desde = i;
      while (nuevas[i + 1]) i++;
      if (muestras[i]!.metros - muestras[desde]!.metros < RECIENTE && tramos.length) continue; // un roce, no otra calle
      // Un poco más por cada lado, para que toque la calle de la que sale.
      const de = Math.max(0, desde - CERCA / PASO);
      tramos.push(muestras.slice(de, i + 1 + CERCA / PASO).map((m) => m.punto));
    }
  });
  return tramos;
}

/**
 * Qué parte del recorrido va en línea recta de una parada a la siguiente. La fuente rellena así lo que no conoce: en
 * un trayecto entero hecho de rectas, el dibujo cruza por encima de las casas.
 */
export function parteRecta(puntos: PuntoTrazado[], paradas: PuntoTrazado[]): number {
  const metros = (a: PuntoTrazado, b: PuntoTrazado) => Math.hypot((a[0] - b[0]) * 111_320, (a[1] - b[1]) * 111_320 * Math.cos((a[0] * Math.PI) / 180));
  const enParada = puntos.map((p) => paradas.some((q) => metros(p, q) < 2));
  let total = 0;
  let rectas = 0;
  puntos.slice(1).forEach((p, i) => {
    const largo = metros(puntos[i]!, p);
    total += largo;
    if (enParada[i] && enParada[i + 1] && largo > 100) rectas += largo;
  });
  return total ? rectas / total : 0;
}

/** El trazado de cada línea del horario, a partir de shapes.txt. Lo que falte o esté mal se avisa y se queda sin dibujar. */
export function convertirTrazados(shapes: string, { lineas, paradas, trayectos }: Pick<Horario, 'lineas' | 'paradas' | 'trayectos'>): { trazados: Trazados; avisos: string[] } {
  const puntos = new Map<string, { orden: number; punto: PuntoTrazado }[]>();
  for (const f of leerCsv(shapes)) {
    const lista = puntos.get(f.shape_id!) ?? [];
    lista.push({ orden: Number(f.shape_pt_sequence), punto: [Number(f.shape_pt_lat), Number(f.shape_pt_lon)] });
    puntos.set(f.shape_id!, lista);
  }
  const trazados: Trazados = {};
  const avisos: string[] = [];
  lineas.forEach((linea, i) => {
    const buenos: PuntoTrazado[][] = [];
    for (const id of new Set(trayectos.filter((t) => t.linea === i).map((t) => t.id))) {
      const suyos = (puntos.get(id) ?? []).sort((a, b) => a.orden - b.orden).map((p) => p.punto);
      if (suyos.length < 2) avisos.push(`Trayecto ${id}: sin trazado`);
      else if (!suyos.every(([lat, lon]) => enZona({ lat, lon }))) avisos.push(`Trayecto ${id}: su trazado se sale de la zona`);
      else buenos.push(suyos);
    }
    const suyas = [...new Set(trayectos.filter((t) => t.linea === i).flatMap((t) => t.paradas))].map((n): PuntoTrazado => [paradas[n]![2], paradas[n]![3]]);
    const porCalles = buenos.filter((p) => parteRecta(p, suyas) < 0.5);
    if (buenos.length) trazados[linea.id] = sinRepetir(porCalles.length ? porCalles : buenos).map((tramo) => comprimir(simplificarTrazado(tramo)));
  });
  return { trazados, avisos };
}

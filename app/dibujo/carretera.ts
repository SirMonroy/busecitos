// La carretera del cartel, dibujada en una caja de 390 x 490. Es una cinta que se pliega: tres tramos de
// curvas de Bézier. El bus rueda por el de arriba (lejos) o por el de abajo (cerca de la parada).
type Punto = [number, number];
type Curva = [Punto, Punto, Punto, Punto];

const GROSOR = 31;
const TRAMOS: Record<'arriba' | 'reves' | 'abajo', Curva[]> = {
  arriba: [[[425, 316], [330, 306], [200, 312], [200, 352]]],
  reves: [[[200, 352], [200, 384], [352, 366], [352, 402]]],
  abajo: [[[352, 402], [352, 436], [190, 428], [90, 438]], [[90, 438], [50, 442], [10, 444], [-25, 446]]],
};

function cinta(tramo: Curva[]): string {
  const bajo = ([x, y]: Punto): Punto => [x, y + GROSOR];
  const ida = tramo.map(([, b, c, d]) => ` C${b} ${c} ${d}`).join('');
  const vuelta = [...tramo].reverse().map(([a, b, c]) => ` C${bajo(c)} ${bajo(b)} ${bajo(a)}`).join('');
  return `M${tramo[0]![0]}${ida} L${bajo(tramo.at(-1)![3])}${vuelta} Z`;
}

export const CINTA = { arriba: cinta(TRAMOS.arriba), reves: cinta(TRAMOS.reves), abajo: cinta(TRAMOS.abajo) };
export const ONDA = 'M0 424 C70 424 96 356 176 352 C232 350 262 330 284 288 C306 246 350 232 392 232 V492 H0 Z';

const muestras = (tramo: Curva[]): Punto[] =>
  tramo.flatMap((q) =>
    Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      const u = 1 - t;
      const en = (j: 0 | 1) => u ** 3 * q[0][j] + 3 * u * u * t * q[1][j] + 3 * u * t * t * q[2][j] + t ** 3 * q[3][j];
      return [en(0), en(1)] as Punto;
    }),
  );
const VIA = { lejos: muestras(TRAMOS.arriba), cerca: muestras(TRAMOS.abajo) };

/** Altura de la carretera en x. Los puntos van de derecha a izquierda. */
function altura(via: Punto[], x: number): number {
  const i = via.findIndex((p) => p[0] <= x);
  if (i <= 0) return via.at(i)![1];
  const [p, q] = [via[i - 1]!, via[i]!];
  return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0] || 1);
}

export interface Sitio {
  lejos: boolean;
  x: number;
}

/** Dónde va el bus cuando faltan esos minutos: hasta 5, en el tramo de abajo. */
export function sitioDe(minutos: number): Sitio {
  return minutos > 5 ? { lejos: true, x: 268 + (Math.min(10, minutos) - 6) * 13 } : { lejos: false, x: 58 + Math.max(0, minutos) * 27 };
}

/** Punto donde se apoya la rueda trasera del dibujo del bus. */
export const EJE = { x: 60, y: 45.8 };
const ENTRE_RUEDAS = 52;
const TOPE = 204; // más a la derecha, la cinta de abajo se pliega

/** "transform" del bus, con las dos ruedas sobre la carretera. */
export function colocar({ lejos, x }: Sitio): string {
  const via = lejos ? VIA.lejos : VIA.cerca;
  const x1 = lejos ? x : Math.min(TOPE, x);
  const y1 = altura(via, x1 + EJE.x);
  const y2 = altura(via, x1 + EJE.x + ENTRE_RUEDAS);
  const giro = (Math.atan2(y2 - y1, ENTRE_RUEDAS) * 180) / Math.PI;
  return `translate(${x1.toFixed(1)} ${(y1 - EJE.y).toFixed(1)}) rotate(${giro.toFixed(2)} ${EJE.x} ${EJE.y})`;
}

/** Grados que gira una rueda al avanzar esos píxeles. */
export const giroRueda = (px: number) => ((px / 7.85) * 180) / Math.PI;

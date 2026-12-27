/**
 * Por qué calles va cada línea: su id y sus tramos, comprimidos. Las calles por las que pasan varios de sus trayectos
 * van una sola vez. Está en un archivo aparte del horario (datos/trazados.json) porque solo hace falta en el mapa.
 */
export type Trazados = Record<string, string[]>;
export type PuntoTrazado = [lat: number, lon: number];

const PRECISION = 1e5; // 5 decimales: 1 m

/**
 * El formato "polyline" de Google: cada punto se guarda como la diferencia con el anterior, en letras. Ocupa mucho
 * menos que los números sueltos.
 */
export function comprimir(puntos: readonly PuntoTrazado[]): string {
  let texto = '';
  let antes = [0, 0];
  for (const punto of puntos) {
    const ahora = punto.map((x) => Math.round(x * PRECISION));
    for (const i of [0, 1]) {
      const salto = ahora[i]! - antes[i]!;
      let n = salto < 0 ? ~(salto << 1) : salto << 1;
      for (; n >= 32; n >>= 5) texto += String.fromCharCode((n & 31) + 95);
      texto += String.fromCharCode(n + 63);
    }
    antes = ahora;
  }
  return texto;
}

export function descomprimir(texto: string): PuntoTrazado[] {
  const puntos: PuntoTrazado[] = [];
  const donde: [number, number] = [0, 0];
  let i = 0;
  while (i < texto.length) {
    for (const eje of [0, 1] as const) {
      let n = 0;
      let bits = 0;
      let letra: number;
      do {
        letra = texto.charCodeAt(i++) - 63;
        if (!(letra >= 0 && letra < 64)) throw new Error('trazado roto');
        n |= (letra & 31) << bits;
        bits += 5;
      } while (letra >= 32);
      donde[eje] += n & 1 ? ~(n >> 1) : n >> 1;
    }
    puntos.push([donde[0] / PRECISION, donde[1] / PRECISION]);
  }
  return puntos;
}

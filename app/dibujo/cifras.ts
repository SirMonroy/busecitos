// Contornos de Sofia Sans Extra Condensed 900 (licencia OFL, en app/fuentes) en una caja de 100 de alto:
// [ancho, contornos], y cada contorno es una lista x, y, x, y...
import glifos from './glifos.json';

const GLIFOS = glifos as unknown as Record<string, [number, number[][]]>;

export interface Trazo {
  d: string; // para <path d="...">
  ancho: number; // px
}

/**
 * Dibuja cifras, ":" , "Ya" o "Xa". "fuerza" es cuánto ondulan (0 = rectas: solo es el horario) y "fase", en qué
 * punto de la onda están: al moverla, la onda corre.
 */
export function cifras(texto: string, alto: number, fuerza = 0, fase = 0.6): Trazo {
  const escala = alto / 100;
  let x0 = 0;
  let d = '';
  for (const letra of texto) {
    const glifo = GLIFOS[letra];
    if (!glifo) throw new Error(`No hay dibujo para "${letra}"`);
    const [ancho, contornos] = glifo;
    for (const c of contornos) {
      for (let i = 0; i < c.length; i += 2) {
        const x = x0 + c[i]! + fuerza * Math.sin(c[i + 1]! / 11 + fase);
        const y = c[i + 1]! + fuerza * 0.3 * Math.sin((x0 + c[i]!) / 20 + fase);
        d += `${i ? 'L' : 'M'}${(x * escala).toFixed(1)} ${(y * escala).toFixed(1)}`;
      }
      d += 'Z';
    }
    x0 += ancho;
  }
  return { d, ancho: Math.round(x0 * escala) };
}

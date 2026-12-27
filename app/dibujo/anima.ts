/** Curva de salida: empieza deprisa y frena. */
export const suave = (p: number) => 1 - (1 - p) ** 4;

/** El sistema pide no mover cosas: solo valen los fundidos. */
export const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Llama a "paso" en cada fotograma, de 0 a 1. Devuelve cómo cortarla a medias. */
export function anima(ms: number, paso: (p: number) => void, fin?: () => void): () => void {
  const inicio = performance.now();
  let cuadro = 0;
  const sigue = () => {
    const p = Math.min(1, Math.max(0, (performance.now() - inicio) / ms));
    paso(p);
    if (p < 1) cuadro = requestAnimationFrame(sigue);
    else fin?.();
  };
  paso(0);
  cuadro = requestAnimationFrame(sigue);
  return () => cancelAnimationFrame(cuadro);
}

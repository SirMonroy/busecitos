import { useMemo } from 'react';
import { cifras } from '../dibujo/cifras.ts';

/** Cifras quietas de un tamaño fijo. El cartel grande, que se mueve, las dibuja por su cuenta. */
export function Cifras({ texto, alto, fuerza = 0 }: { texto: string; alto: number; fuerza?: number }) {
  const { d, ancho } = useMemo(() => cifras(texto, alto, fuerza), [texto, alto, fuerza]);
  return (
    <svg className="cifras" width={ancho} height={alto} aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

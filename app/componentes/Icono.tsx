/** Dibujo de trazo de 24 x 24, del color del texto. */
export function Icono({ d, relleno = false }: { d: string; relleno?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={relleno ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

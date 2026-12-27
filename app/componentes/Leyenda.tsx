import type { CSSProperties } from 'react';
import type { Horario, Linea } from '../../core/tipos.ts';
import { cifras } from '../dibujo/cifras.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { usarTextos } from '../i18n/index.ts';
import './leyenda.css';

export const lineaDeMuestra = ({ lineas }: Horario): Linea => lineas.find((l) => l.nombre === '4') ?? lineas[0]!;

/** La regla de los carteles: con color va en directo; sin color, es el horario. */
export function Leyenda({ linea }: { linea: Linea }) {
  const t = usarTextos();
  const { fondo, letra } = coloresDe(linea);
  return (
    <div className="leyenda">
      <p>
        <Muestra texto="4" onda={2.8} estilo={{ background: fondo, borderColor: fondo, color: letra }} />
        <span>{t('mas.leer_directo')}</span>
      </p>
      <p>
        <Muestra texto="18:32" onda={0} />
        <span>{t('mas.leer_previsto')}</span>
      </p>
    </div>
  );
}

function Muestra({ texto, onda, estilo }: { texto: string; onda: number; estilo?: CSSProperties }) {
  const { d, ancho } = cifras(texto, 34, onda);
  return (
    <span className="leyenda-muestra" style={estilo} aria-hidden="true">
      <svg viewBox={`0 0 ${ancho} 34`} width={ancho} height="34" className="cifras">
        <path d={d} fill="currentColor" />
      </svg>
      {onda > 0 && 'min'}
    </span>
  );
}

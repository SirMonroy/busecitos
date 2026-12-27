import type { Linea } from '../../core/tipos.ts';
import { coloresDe } from '../dibujo/colores.ts';
import './placa.css';

/**
 * Etiqueta con el número de línea. Rellena de su color si va sobre papel; "hueca", solo con el borde, si va
 * sobre el color de la propia línea.
 */
export function Placa({ linea, hueca = false, grande = false }: { linea: Linea; hueca?: boolean; grande?: boolean }) {
  const { fondo, letra } = coloresDe(linea);
  return (
    <span
      className={grande ? 'placa placa-grande' : 'placa'}
      style={hueca ? { borderColor: letra, color: letra } : { borderColor: fondo, background: fondo, color: letra }}
    >
      {linea.nombre}
    </span>
  );
}

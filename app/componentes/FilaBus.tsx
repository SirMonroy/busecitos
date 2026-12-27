import type { CSSProperties } from 'react';
import type { Proximo } from '../../core/llegadas.ts';
import { cifras } from '../dibujo/cifras.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { usarTextos } from '../i18n/index.ts';
import { Placa } from './Placa.tsx';
import { vistaDe } from './vista.ts';
import './filabus.css';

/** Un bus de la lista. Al tocarlo pasa al cartel. */
export function FilaBus({ bus, ahora, alElegir }: { bus: Proximo; ahora: number; alElegir: () => void }) {
  const t = usarTextos();
  const v = vistaDe(bus, ahora, t);
  const { fondo, letra } = coloresDe(bus.linea);
  const { d, ancho } = cifras(v.cifras, 40, bus.directo ? 2.8 : 0);
  return (
    <button
      type="button"
      className="fila-bus"
      style={bus.directo ? { background: fondo, borderColor: fondo, color: letra } : undefined}
      aria-label={t('parada.elegir', { linea: bus.linea.nombre, destino: bus.destino, cuando: v.leer })}
      onClick={alElegir}
    >
      <Placa linea={bus.linea} hueca={bus.directo} grande />
      <span className="fila-bus-textos">
        <span className="fila-bus-destino">{bus.destino}</span>
        <span className="fila-bus-estado">{bus.directo ? t('comun.directo') : v.dia ? t('parada.dia_previsto', { dia: v.dia }) : t('comun.previsto')}</span>
      </span>
      <svg className="fila-bus-cifras" viewBox={`0 0 ${ancho} 40`} style={{ '--w': ancho } as CSSProperties}>
        <path d={d} fill="currentColor" />
      </svg>
      {v.unidad && <span className="fila-bus-unidad">{v.unidad}</span>}
    </button>
  );
}

import type { Proximo } from '../../core/llegadas.ts';
import { coloresDe } from '../dibujo/colores.ts';
import type { Directo } from '../estado/directo.ts';
import { usarTextos } from '../i18n/index.ts';
import { Cifras } from './Cifras.tsx';
import { Placa } from './Placa.tsx';
import { vistaDe } from './vista.ts';

export interface PropiedadesCartel {
  nombre: string; // de la parada
  bus: Proximo;
  ahora: number;
  directo: Directo['estado'];
  modo: 'inicio' | 'parada'; // en inicio va recortado a 300 de alto; en la parada, entero (490)
}

/** Cartel grande de un bus. PROVISIONAL: falta dibujar la carretera, el bus y sus movimientos. */
export function Cartel({ nombre, bus, ahora, directo, modo }: PropiedadesCartel) {
  const t = usarTextos();
  const v = vistaDe(bus, ahora, t);
  const { fondo, letra } = coloresDe(bus.linea);
  const alto = modo === 'inicio' ? 300 : 490;
  return (
    <div style={{ height: `calc(${alto} * var(--u))`, padding: 20, ...(bus.directo ? { background: fondo, color: letra } : {}) }}>
      <p>{nombre}</p>
      <Placa linea={bus.linea} hueca={bus.directo} />
      <p>{bus.destino}</p>
      <Cifras texto={v.cifras} alto={modo === 'inicio' ? 70 : 140} fuerza={bus.directo ? 3.7 : 0} />
      <p>
        {v.unidad} {t(bus.directo ? 'comun.directo' : directo === 'caido' ? 'comun.sin_directo' : 'comun.previsto')}
      </p>
    </div>
  );
}

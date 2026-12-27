import { useCallback, useLayoutEffect, useState, type MouseEvent } from 'react';
import type { Indice } from '../../core/horario.ts';
import { proximos, type Proximo } from '../../core/llegadas.ts';
import type { Parada } from '../../core/tipos.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { usarDirecto, type Directo } from '../estado/directo.ts';
import { usarAhora } from '../estado/reloj.ts';
import { abrirParada, enlaceParada } from '../estado/ruta.ts';
import { usarTextos, type Traductor } from '../i18n/index.ts';
import { Cartel } from './Cartel.tsx';
import { Cifras } from './Cifras.tsx';
import { Placa } from './Placa.tsx';
import { vistaDe } from './vista.ts';
import './FilaParada.css';

export interface PropiedadesFilaParada {
  parada: Parada;
  propio?: string; // el nombre que le ha puesto la persona
  nota: string; // la distancia, o el nombre oficial si tiene uno propio
  grande: boolean; // la primera del inicio, con su cartel
  tapada: boolean; // hay otra pantalla encima: no se consulta el directo
  indice: Indice;
  alSaber: (stopId: string, estado: Directo['estado'] | null) => void; // null: fuera de la pantalla
}

/** Una parada del inicio con sus próximos buses. Solo consulta el directo mientras se ve. */
export function FilaParada({ parada: [id, oficial], propio, nota, grande, tapada, indice, alSaber }: PropiedadesFilaParada) {
  const t = usarTextos();
  const nombre = propio?.trim() || oficial;
  const ahora = usarAhora();
  const [ref, visible] = usarVisible();
  const directo = usarDirecto(visible && !tapada ? id : null);
  const buses = proximos(indice, id, ahora, directo.llegadas, 3);
  const primero = buses[0];

  useLayoutEffect(() => {
    if (!tapada) alSaber(id, visible ? directo.estado : null);
  }, [alSaber, id, visible, tapada, directo.estado]);

  if (grande && primero) {
    return (
      <li ref={ref}>
        <a className="fila-parada pulsa" href={enlaceParada(id)} aria-label={`${nota ? `${nombre}, ${nota}` : nombre}: ${leerBus(primero, ahora, t)}`} onClick={(e) => alAbrir(e, id, 'cartel')}>
          <Cartel nombre={nombre} nota={nota} bus={primero} ahora={ahora} directo={visible && !tapada ? directo.estado : 'bien'} modo="inicio" />
        </a>
      </li>
    );
  }
  return (
    <li ref={ref}>
      <a className="fila-parada pulsa" href={enlaceParada(id)} onClick={(e) => alAbrir(e, id, 'fila')}>
        <span className="fila-parada-titulo">
          <span className="fila-parada-nombre">{nombre}</span>
          {nota && <span className="fila-parada-nota">{nota}</span>}
        </span>
        {primero ? (
          <span className="fila-parada-buses" data-franja>
            {buses.map((bus) => (
              <Casilla key={bus.clave} bus={bus} ahora={ahora} />
            ))}
          </span>
        ) : (
          <span className="fila-parada-vacia">{t('comun.sin_buses')}</span>
        )}
      </a>
    </li>
  );
}

function Casilla({ bus, ahora }: { bus: Proximo; ahora: number }) {
  const t = usarTextos();
  const v = vistaDe(bus, ahora, t);
  const { fondo, letra } = coloresDe(bus.linea);
  return (
    <span className="casilla" style={bus.directo ? { background: fondo, borderColor: fondo, color: letra } : undefined}>
      <span className="oculto">{leerBus(bus, ahora, t)}.</span>
      <span className="casilla-linea" aria-hidden="true">
        <Placa linea={bus.linea} hueca={bus.directo} />
        {v.dia && <span className="casilla-dia">{v.dia}</span>}
      </span>
      <span className="casilla-destino" aria-hidden="true">{bus.destino}</span>
      <span className="casilla-hora" aria-hidden="true">
        <Cifras texto={v.cifras} alto={28} fuerza={bus.directo ? 2.6 : 0} />
        {v.unidad && <span className="casilla-unidad">{v.unidad}</span>}
      </span>
    </span>
  );
}

const leerBus = (bus: Proximo, ahora: number, t: Traductor) =>
  `${t('comun.linea', { linea: bus.linea.nombre })}, ${bus.destino}, ${vistaDe(bus, ahora, t).leer}`;

function alAbrir(e: MouseEvent, id: string, tipo: 'cartel' | 'fila') {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // abrir en otra pestaña
  e.preventDefault();
  abrirParada(id, e.currentTarget.querySelector('[data-franja]') ?? e.currentTarget, tipo);
}

function usarVisible() {
  const [visible, ponerVisible] = useState(false);
  const ref = useCallback((elemento: Element | null) => {
    if (!elemento) return;
    const observador = new IntersectionObserver((cambios) => ponerVisible(cambios.at(-1)!.isIntersecting));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  return [ref, visible] as const;
}

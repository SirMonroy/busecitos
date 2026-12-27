import { useLayoutEffect } from 'react';
import type { Indice } from '../../core/horario.ts';
import { describir } from '../../core/seguimiento.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { avanzar, ENLACE_VIAJE } from '../estado/ruta.ts';
import { usarEnMarcha } from '../estado/seguimiento.ts';
import { usarTextos } from '../i18n/index.ts';
import { Icono } from './Icono.tsx';
import { Placa } from './Placa.tsx';
import './burbuja.css';

/** El viaje que se sigue, flotando sobre cualquier pestaña. Al tocarla se ven todas las paradas que quedan. */
export function Burbuja({ indice: { horario } }: { indice: Indice }) {
  const t = usarTextos();
  const viaje = usarEnMarcha();
  const hay = viaje !== null;
  useLayoutEffect(() => {
    if (!hay) return;
    document.documentElement.dataset.burbuja = '';
    return () => void delete document.documentElement.dataset.burbuja;
  }, [hay]);
  if (!viaje) return null;

  const { situacion: s } = viaje;
  const linea = horario.lineas.find((l) => l.id === viaje.viaje.buses[s.bus]!.linea);
  const { titulo, texto } = describir(viaje.viaje, s, (id) => horario.lineas.find((l) => l.id === id)?.nombre ?? '', (id) => horario.paradas.find((p) => p[0] === id)?.[1] ?? id);
  const colores = linea && s.fuente === 'directo' ? coloresDe(linea) : null;
  return (
    <a
      className="burbuja pulsa"
      href={ENLACE_VIAJE}
      style={colores ? { background: colores.fondo, borderColor: colores.fondo, borderStyle: 'solid', color: colores.letra } : undefined}
      onClick={(e) => {
        e.preventDefault();
        avanzar(ENLACE_VIAJE);
      }}
    >
      <span className="oculto">{t('viaje.titulo')}. </span>
      {linea && <Placa linea={linea} hueca={!!colores} grande />}
      <span className="burbuja-textos">
        <strong>{t(`viaje.${titulo[0]}`, titulo[1])}</strong> <span>{t(`viaje.${texto[0]}`, texto[1])}</span>
      </span>
      <Icono d="M9 5 L16 12 L9 19" />
    </a>
  );
}

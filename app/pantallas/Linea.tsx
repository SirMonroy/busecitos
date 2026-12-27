import { useEffect, useMemo, useRef, useState } from 'react';
import { enMadrid } from '../../core/fechas.ts';
import { frecuenciaDe, lineaDe, salidasDeLinea } from '../../core/lineas.ts';
import type { Horario } from '../../core/tipos.ts';
import { Icono } from '../componentes/Icono.tsx';
import { coloresDe } from '../dibujo/colores.ts';
import { abrirParada, enlaceParada, volverA } from '../estado/ruta.ts';
import { usarAhora } from '../estado/reloj.ts';
import { usarTextos } from '../i18n/index.ts';
import './linea.css';

const conGuiones = (fecha: string) => fecha.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3');
const dos = (n: number) => String(n).padStart(2, '0');
const comoHora = (s: number) => `${dos(Math.floor(s / 3600) % 24)}:${dos(Math.floor(s / 60) % 60)}`;

/** Horario de una línea: a qué hora sale cada trayecto de su primera parada, y por dónde pasa. */
export function Linea({ id, horario }: { id: string; horario: Horario }) {
  const t = usarTextos();
  const reloj = enMadrid(usarAhora());
  const [fecha, ponerFecha] = useState(reloj.fecha);
  const titulo = useRef<HTMLHeadingElement>(null);
  const linea = lineaDe(horario, id);
  const trayectos = useMemo(() => salidasDeLinea(horario, id, fecha), [horario, id, fecha]);
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []);

  const { fondo, letra } = linea ? coloresDe(linea) : { fondo: 'var(--papel)', letra: 'var(--tinta)' };
  return (
    <main className="pantalla linea">
      <header style={{ background: fondo, color: letra }}>
        <button type="button" className="linea-volver" aria-label={t('parada.volver')} onClick={() => volverA('#/mas')}>
          <Icono d="M20 12 H4.5 M11 5 L4 12 L11 19" />
        </button>
        <h1 ref={titulo} tabIndex={-1}>{linea ? t('comun.linea', { linea: linea.nombre }) : t('linea.no_existe')}</h1>
        <p>{linea?.recorrido}</p>
      </header>
      {linea && (
        <>
          <label className="linea-dia">
            {t('linea.dia')}
            <input
              type="date"
              value={conGuiones(fecha)}
              min={conGuiones(horario.desde)}
              max={conGuiones(horario.hasta)}
              required
              onChange={(e) => {
                const nueva = e.target.value.replaceAll('-', '');
                if (nueva >= horario.desde && nueva <= horario.hasta) ponerFecha(nueva);
              }}
            />
          </label>
          {!trayectos.length && <p role="status" className="linea-nota">{t('linea.no_circula')}</p>}
          {trayectos.map((tr) => {
            const minuto = Math.floor(reloj.segundos / 60) * 60;
            const proxima = fecha === reloj.fecha ? tr.salidas.find((s) => s >= minuto) : undefined;
            const pasada = (s: number) => fecha < reloj.fecha || (fecha === reloj.fecha && s < minuto);
            const cada = frecuenciaDe(tr.salidas);
            return (
            <section key={tr.id}>
              <h2>{t('linea.hacia', { destino: tr.destino })}</h2>
              <p>{t('linea.sale_de', { parada: tr.paradas[0]![1] })}</p>
              {tr.salidas.length > 1 && (
                <p className="linea-resumen">
                  {t('linea.de_a', { primera: comoHora(tr.salidas[0]!), ultima: comoHora(tr.salidas.at(-1)!) })}
                  {cada !== null && ` ${t('linea.cada', { n: cada })}`}
                </p>
              )}
              <ul className="linea-horas">
                {tr.salidas.map((s) => (
                  <li key={s} className={s === proxima ? 'linea-proxima' : pasada(s) ? 'linea-pasada' : undefined}>
                    {s === proxima && <span className="oculto">{t('linea.proxima')} </span>}
                    {comoHora(s)}
                  </li>
                ))}
              </ul>
              <details>
                <summary>{t('linea.ver_paradas', { n: tr.paradas.length })}</summary>
                <ol>
                  {tr.paradas.map(([stopId, nombre], i) => (
                    <li key={i}>
                      <a
                        href={enlaceParada(stopId)}
                        onClick={(e) => {
                          e.preventDefault();
                          abrirParada(stopId, e.currentTarget);
                        }}
                      >
                        {nombre}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            </section>
            );
          })}
          {trayectos.length > 0 && <p className="linea-nota">{t('linea.previstas')}</p>}
        </>
      )}
    </main>
  );
}

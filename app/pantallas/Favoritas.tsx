import { useMemo, useRef, useState } from 'react';
import type { Indice } from '../../core/horario.ts';
import type { Parada } from '../../core/tipos.ts';
import { Icono } from '../componentes/Icono.tsx';
import { ListaParadas } from '../componentes/ListaParadas.tsx';
import { ICONOS, type IdIcono } from '../dibujo/emblemas.ts';
import { favoritas, LARGO_NOMBRE, ponerIcono, ponerNombre, usarIconos, usarNombres } from '../estado/favoritas.ts';
import { usarTextos } from '../i18n/index.ts';
import './favoritas.css';

/** Las paradas favoritas, en el orden que se elija. Al editar se ordenan, se quitan y se les pone nombre. */
export function Favoritas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const guardadas = favoritas.usar();
  const nombres = usarNombres();
  const iconos = usarIconos();
  const [eligiendo, ponerEligiendo] = useState<string | null>(null); // la parada a la que se le elige icono
  const boton = useRef<HTMLButtonElement>(null);
  const porId = useMemo(() => new Map(indice.horario.paradas.map((p) => [p[0], p])), [indice]);
  const paradas = guardadas.map((id) => porId.get(id)).filter((p) => p !== undefined);

  // Mientras se edita, las quitadas siguen en su sitio: otro toque en la estrella las devuelve.
  const [borrador, ponerBorrador] = useState<{ parada: Parada; quitada: boolean }[] | null>(null);
  const cambiar = (nuevo: NonNullable<typeof borrador>) => {
    ponerBorrador(nuevo);
    // Las que ya no están en el horario no se ven, pero no se pierden.
    const ocultas = guardadas.filter((id) => !porId.has(id));
    favoritas.poner([...nuevo.filter((f) => !f.quitada).map((f) => f.parada[0]), ...ocultas]);
  };
  const mover = (i: number, paso: 1 | -1) => cambiar(borrador!.map((f, j, todas) => (j === i ? todas[i + paso]! : j === i + paso ? todas[i]! : f)));

  return (
    <main className="pantalla">
      <header className="favoritas-cabecera">
        <h1>{t('favoritas.titulo')}</h1>
        {(borrador || paradas.length > 0) && (
          <button ref={boton} type="button" className="favoritas-nombres pulsa" onClick={() => {
              ponerEligiendo(null);
              ponerBorrador(borrador ? null : paradas.map((parada) => ({ parada, quitada: false })));
            }}>
            {t(borrador ? 'favoritas.listo' : 'favoritas.editar')}
          </button>
        )}
      </header>
      {borrador ? (
        <form
          className="favoritas-campos"
          onSubmit={(e) => {
            e.preventDefault();
            boton.current?.focus(); // el campo desaparece
            ponerBorrador(null);
          }}
        >
          <p>{t('favoritas.ayuda')}</p>
          {borrador.map(({ parada: [id, oficial], quitada }, i) => (
            <div key={id} className={quitada ? 'favoritas-fila favoritas-quitada' : 'favoritas-fila'}>
              <span aria-hidden="true">{oficial}</span>
              <span className="favoritas-mandos">
                <button type="button" className="pulsa" disabled={i === 0} aria-label={t('favoritas.subir', { parada: oficial })} onClick={() => mover(i, -1)}>
                  <Icono d="M12 20 V5 M5 11.5 L12 4.5 L19 11.5" />
                </button>
                <button type="button" className="pulsa" disabled={i === borrador.length - 1} aria-label={t('favoritas.bajar', { parada: oficial })} onClick={() => mover(i, 1)}>
                  <Icono d="M12 4 V19 M5 12.5 L12 19.5 L19 12.5" />
                </button>
                <button
                  type="button"
                  className="pulsa"
                  aria-label={t('favoritas.estrella', { parada: oficial })}
                  aria-pressed={!quitada}
                  onClick={() => cambiar(borrador.map((f, j) => (j === i ? { ...f, quitada: !quitada } : f)))}
                >
                  <Icono relleno={!quitada} d="M12 3.5 L14.6 9 L20.6 9.7 L16.2 13.8 L17.4 19.8 L12 16.8 L6.6 19.8 L7.8 13.8 L3.4 9.7 L9.4 9 Z" />
                </button>
              </span>
              <button
                type="button"
                className={iconos[id] ? 'favoritas-icono favoritas-con-icono pulsa' : 'favoritas-icono pulsa'}
                disabled={quitada}
                aria-expanded={eligiendo === id}
                aria-label={t('favoritas.icono_para', { parada: oficial, icono: t(`iconos.${iconos[id] ?? 'ninguno'}`) })}
                onClick={() => ponerEligiendo(eligiendo === id ? null : id)}
              >
                <Icono d={iconos[id] ? ICONOS[iconos[id]] : 'M12 5 V19 M5 12 H19'} />
              </button>
              <input
                type="text"
                enterKeyHint="done"
                autoComplete="off"
                disabled={quitada}
                maxLength={LARGO_NOMBRE}
                aria-label={t('favoritas.nombre_para', { parada: oficial })}
                placeholder={t('favoritas.ejemplo')}
                value={nombres[id] ?? ''}
                onChange={(e) => ponerNombre(id, e.target.value)}
              />
              {eligiendo === id && !quitada && (
                <ElegirIcono
                  parada={oficial}
                  valor={iconos[id] ?? null}
                  elegir={(icono, tocado) => {
                    // El panel desaparece: el foco vuelve al botón que lo abrió.
                    tocado.closest('.favoritas-fila')?.querySelector<HTMLElement>('.favoritas-icono')?.focus();
                    ponerIcono(id, icono);
                    ponerEligiendo(null);
                  }}
                />
              )}
            </div>
          ))}
          <button type="submit" hidden />
        </form>
      ) : !paradas.length ? (
        <div className="favoritas-vacio">
          <h2>{t('favoritas.vacio_titulo')}</h2>
          <p>{t('favoritas.vacio')}</p>
          <a className="pildora pildora-llena pulsa" href="#/">
            {t('favoritas.buscar')}
          </a>
        </div>
      ) : (
        <ListaParadas
          indice={indice}
          filas={paradas.map((parada) => {
            const propio = nombres[parada[0]]?.trim();
            return { parada, propio, nota: propio ? parada[1] : '' };
          })}
        />
      )}
    </main>
  );
}

const OPCIONES = [null, ...(Object.keys(ICONOS) as IdIcono[])];

/** Los iconos que puede llevar una favorita en el mapa. */
function ElegirIcono({ parada, valor, elegir }: { parada: string; valor: IdIcono | null; elegir: (icono: IdIcono | null, tocado: HTMLElement) => void }) {
  const t = usarTextos();
  return (
    <div className="favoritas-iconos" role="group" aria-label={t('favoritas.iconos', { parada })}>
      {OPCIONES.map((id) => (
        <button key={id ?? ''} type="button" className="pulsa" aria-label={t(`iconos.${id ?? 'ninguno'}`)} aria-pressed={id === valor} onClick={(e) => elegir(id, e.currentTarget)}>
          <Icono d={id ? ICONOS[id] : 'M12 4 A8 8 0 1 1 12 20 A8 8 0 1 1 12 4 M6.5 17.5 L17.5 6.5'} />
        </button>
      ))}
    </div>
  );
}

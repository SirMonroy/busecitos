import { useMemo, useRef, useState } from 'react';
import type { Indice } from '../../core/horario.ts';
import { ListaParadas } from '../componentes/ListaParadas.tsx';
import { favoritas, LARGO_NOMBRE, ponerNombre, usarNombres } from '../estado/favoritas.ts';
import { usarTextos } from '../i18n/index.ts';
import './favoritas.css';

/** Las paradas favoritas, en el orden en que se añadieron. El botón cambia la lista por los campos para ponerles nombre. */
export function Favoritas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const guardadas = favoritas.usar();
  const nombres = usarNombres();
  const [editando, ponerEditando] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const porId = useMemo(() => new Map(indice.horario.paradas.map((p) => [p[0], p])), [indice]);
  const paradas = guardadas.map((id) => porId.get(id)).filter((p) => p !== undefined);

  return (
    <main className="pantalla">
      <header className="favoritas-cabecera">
        <h1>{t('favoritas.titulo')}</h1>
        {paradas.length > 0 && (
          <button ref={boton} type="button" className="favoritas-nombres pulsa" onClick={() => ponerEditando(!editando)}>
            {t(editando ? 'favoritas.listo' : 'favoritas.cambiar_nombres')}
          </button>
        )}
      </header>
      {!paradas.length ? (
        <p className="favoritas-vacio">{t('favoritas.vacio')}</p>
      ) : editando ? (
        <form
          className="favoritas-campos"
          onSubmit={(e) => {
            e.preventDefault();
            boton.current?.focus(); // el campo desaparece
            ponerEditando(false);
          }}
        >
          <p>{t('favoritas.ayuda')}</p>
          {paradas.map(([id, oficial]) => (
            <label key={id}>
              <span>{oficial}</span>
              <input
                type="text"
                enterKeyHint="done"
                autoComplete="off"
                maxLength={LARGO_NOMBRE}
                aria-label={t('favoritas.nombre_para', { parada: oficial })}
                placeholder={t('favoritas.ejemplo')}
                value={nombres[id] ?? ''}
                onChange={(e) => ponerNombre(id, e.target.value)}
              />
            </label>
          ))}
          <button type="submit" hidden />
        </form>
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

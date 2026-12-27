import { useRef, type MouseEvent } from 'react';
import { lineasDeParada, type Indice } from '../../core/horario.ts';
import { buscarParadas, simplificar } from '../../core/paradas.ts';
import type { Parada } from '../../core/tipos.ts';
import { favoritas, usarNombres } from '../estado/favoritas.ts';
import { apuntarReciente, recientes } from '../estado/recientes.ts';
import { abrirParada, enlaceParada } from '../estado/ruta.ts';
import { usarTextos } from '../i18n/index.ts';
import { Placa } from './Placa.tsx';
import './Buscador.css';

const MAXIMO = 30;

export interface PropiedadesBuscador {
  texto: string;
  alCambiar: (texto: string) => void;
  etiqueta?: string; // si no se busca una parada
  ejemplo?: string;
  enfocar?: boolean; // empieza listo para escribir
  alEnviar?: () => void; // al pulsar "Buscar" en el teclado
}

export function Buscador({ texto, alCambiar, etiqueta, ejemplo, enfocar, alEnviar }: PropiedadesBuscador) {
  const t = usarTextos();
  const campo = useRef<HTMLInputElement>(null);
  return (
    <form
      className="buscador"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        campo.current?.blur(); // esconde el teclado para ver los resultados
        alEnviar?.();
      }}
    >
      <label className="buscador-campo">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 L20.5 20.5" />
        </svg>
        <input
          ref={campo}
          type="search"
          autoFocus={enfocar}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={etiqueta ?? t('inicio.buscar')}
          placeholder={ejemplo ?? t('inicio.buscar_ejemplo')}
          value={texto}
          onChange={(e) => alCambiar(e.target.value)}
        />
      </label>
      {texto && (
        <button
          type="button"
          className="buscador-borrar pulsa"
          aria-label={t('inicio.borrar')}
          onClick={() => {
            alCambiar('');
            campo.current?.focus();
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6 L18 18 M18 6 L6 18" />
          </svg>
        </button>
      )}
    </form>
  );
}

export function Resultados({ texto, indice }: { texto: string; indice: Indice }) {
  const t = usarTextos();
  const nombres = usarNombres();
  const guardadas = favoritas.usar();
  // Primero las favoritas a las que la persona llama así: "casa" encuentra su parada.
  const palabras = simplificar(texto).split(/\s+/).filter(Boolean);
  const mias = indice.horario.paradas.filter(([id]) => {
    const propio = guardadas.includes(id) && simplificar(nombres[id] ?? '');
    return propio && palabras.every((p) => propio.includes(p));
  });
  const encontradas = [...mias, ...buscarParadas(indice.horario, texto, MAXIMO + 1).filter((p) => !mias.includes(p))];
  const paradas = encontradas.slice(0, MAXIMO);
  return (
    <>
      <p role="status" className={paradas.length ? 'oculto' : 'inicio-linea'}>
        {paradas.length ? t('inicio.encontradas', { n: paradas.length }) : t('inicio.sin_resultados', { texto: texto.trim() })}
      </p>
      <ListaResultados paradas={paradas} indice={indice} />
      {encontradas.length > MAXIMO && <p className="inicio-linea">{t('inicio.hay_mas')}</p>}
    </>
  );
}

/** Las últimas que se han abierto buscando, para no tener que escribir otra vez. */
export function Recientes({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const paradas = recientes.usar().flatMap((id) => indice.horario.paradas.filter((p) => p[0] === id));
  if (!paradas.length) return null;
  return (
    <section className="recientes" aria-labelledby="titulo-recientes">
      <div className="recientes-titulo">
        <h2 id="titulo-recientes">{t('inicio.recientes')}</h2>
        <button type="button" className="pulsa" aria-label={t('inicio.borrar_recientes')} onClick={() => recientes.poner([])}>
          {t('inicio.borrar_corto')}
        </button>
      </div>
      <ListaResultados paradas={paradas} indice={indice} />
    </section>
  );
}

function ListaResultados({ paradas, indice }: { paradas: Parada[]; indice: Indice }) {
  const t = usarTextos();
  const nombres = usarNombres();
  const guardadas = favoritas.usar();
  return (
    <ul>
      {paradas.map(([id, oficial]) => {
        const propio = guardadas.includes(id) && nombres[id]?.trim();
        return (
          <li key={id}>
            <a className="resultado" href={enlaceParada(id)} onClick={(e) => alAbrir(e, id)}>
              <span className="resultado-nombre">
                {propio || oficial}
                {propio && <span className="resultado-oficial"> {oficial}</span>}
              </span>
              <span className="resultado-codigo">{t('parada.codigo', { codigo: id })}</span>
              <span className="resultado-lineas">
                {lineasDeParada(indice, id).map((linea) => (
                  <Placa key={linea.id} linea={linea} />
                ))}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function alAbrir(e: MouseEvent, id: string) {
  apuntarReciente(id);
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // abrir en otra pestaña
  e.preventDefault();
  abrirParada(id, e.currentTarget);
}

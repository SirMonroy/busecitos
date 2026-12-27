import { useRef, type MouseEvent } from 'react';
import { lineasDeParada, type Indice } from '../../core/horario.ts';
import { buscarParadas } from '../../core/paradas.ts';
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
  const encontradas = buscarParadas(indice.horario, texto, MAXIMO + 1);
  const paradas = encontradas.slice(0, MAXIMO);
  return (
    <>
      <p role="status" className={paradas.length ? 'oculto' : 'inicio-linea'}>
        {paradas.length ? t('inicio.encontradas', { n: paradas.length }) : t('inicio.sin_resultados', { texto: texto.trim() })}
      </p>
      <ul>
        {paradas.map(([id, nombre]) => (
          <li key={id}>
            <a className="resultado" href={enlaceParada(id)} onClick={(e) => alAbrir(e, id)}>
              <span className="resultado-nombre">{nombre}</span>
              <span className="resultado-codigo">{t('parada.codigo', { codigo: id })}</span>
              <span className="resultado-lineas">
                {lineasDeParada(indice, id).map((linea) => (
                  <Placa key={linea.id} linea={linea} />
                ))}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {encontradas.length > MAXIMO && <p className="inicio-linea">{t('inicio.hay_mas')}</p>}
    </>
  );
}

function alAbrir(e: MouseEvent, id: string) {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // abrir en otra pestaña
  e.preventDefault();
  abrirParada(id, e.currentTarget);
}

import { useMemo } from 'react';
import { rellenar } from '../../core/textos.ts';
import { idioma, type Idioma } from '../estado/ajustes.ts';
import es from './es.json';
import gl from './gl.json';

type Textos = typeof es;
/** "seccion.texto". Si falta en es.json o en gl.json, no compila. */
export type Clave = { [S in keyof Textos]: `${S}.${keyof Textos[S] & string}` }[keyof Textos];
export type Traductor = (clave: Clave, datos?: Record<string, string | number>) => string;

const TEXTOS: Record<Idioma, Textos> = { es, gl };

export function traductor(lengua: Idioma): Traductor {
  const textos = TEXTOS[lengua] as Record<string, Record<string, string>>;
  return (clave, datos = {}) => {
    const [seccion, nombre] = clave.split('.') as [string, string];
    return rellenar(textos[seccion]![nombre]!, datos);
  };
}

/** "25 de diciembre de 2026", a partir de "2026-12-25" o "20261225". */
export const fechaLarga = (fecha: string, lengua: Idioma): string =>
  new Date(fecha.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')).toLocaleDateString([lengua, 'es'], { dateStyle: 'long', timeZone: 'UTC' });

export function usarTextos(): Traductor {
  const lengua = idioma.usar();
  return useMemo(() => traductor(lengua), [lengua]);
}

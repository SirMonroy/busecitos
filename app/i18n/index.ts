import { useMemo } from 'react';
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
    return textos[seccion]![nombre]!.replace(/\{(\w+)\}/g, (_, d: string) => String(datos[d]));
  };
}

export function usarTextos(): Traductor {
  const lengua = idioma.usar();
  return useMemo(() => traductor(lengua), [lengua]);
}

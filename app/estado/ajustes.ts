import { crearAlmacen } from './almacen.ts';

export type Idioma = 'es' | 'gl';
export type Tema = 'auto' | 'claro' | 'oscuro';

const delMovil: Idioma = navigator.language.toLowerCase().startsWith('gl') ? 'gl' : 'es';

export const idioma = crearAlmacen<Idioma>('idioma', delMovil, (x): x is Idioma => x === 'es' || x === 'gl');
export const tema = crearAlmacen<Tema>('tema', 'auto', (x): x is Tema => x === 'auto' || x === 'claro' || x === 'oscuro');

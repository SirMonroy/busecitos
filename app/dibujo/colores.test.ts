import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Horario } from '../../core/tipos.ts';
import { coloresDe, contraste } from './colores.ts';

const { lineas } = JSON.parse(readFileSync(new URL('../public/datos/horario.json', import.meta.url), 'utf8')) as Horario;

it.each(lineas.map((l) => [l.nombre, l] as const))('la línea %s se lee bien', (_, linea) => {
  const { fondo, letra } = coloresDe(linea);
  expect(contraste(fondo, letra)).toBeGreaterThanOrEqual(4.5);
});

it('una línea nueva también', () => {
  for (const color of ['FFFF00', '000080', '808080', 'FF0000']) {
    const { fondo, letra } = coloresDe({ id: '000099', nombre: '99', recorrido: '', color, texto: 'FFFFFF' });
    expect(contraste(fondo, letra)).toBeGreaterThanOrEqual(4.5);
  }
});

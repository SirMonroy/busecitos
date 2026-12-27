import { expect, it } from 'vitest';
import { CINTA, colocar, sitioDe } from './carretera.ts';

const xDe = (m: number) => Number(/translate\((\S+)/.exec(colocar(sitioDe(m)))![1]);

it('cuanto menos falta, más cerca del poste', () => {
  const abajo = [0, 1, 2, 3, 4, 5].map(xDe);
  const arriba = [6, 7, 8, 9, 10].map(xDe);
  for (const xs of [abajo, arriba]) expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(sitioDe(5).lejos).toBe(false);
  expect(sitioDe(6).lejos).toBe(true);
});

it('a partir de 10 minutos el bus espera en el mismo sitio, a la vista', () => {
  expect(colocar(sitioDe(45))).toBe(colocar(sitioDe(10)));
  expect(xDe(45)).toBeLessThan(390);
});

it('los trazos no tienen números rotos', () => {
  for (const d of [...Object.values(CINTA), colocar(sitioDe(3)), colocar({ lejos: true, x: 480 }), colocar({ lejos: false, x: -200 })]) expect(d).not.toMatch(/NaN|undefined/);
});

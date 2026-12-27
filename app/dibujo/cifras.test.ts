import { expect, it } from 'vitest';
import { cifras } from './cifras.ts';

it('dibuja todo lo que la app escribe con cifras', () => {
  for (const texto of ['0123456789', '18:32', 'Ya', 'Xa']) {
    const { d, ancho } = cifras(texto, 100, 3);
    expect(d).toMatch(/^M/);
    expect(d).not.toContain('NaN');
    expect(ancho).toBeGreaterThan(0);
  }
});

it('sin fuerza salen rectas, y el ancho no depende de la onda', () => {
  expect(cifras('1', 100, 0, 1).d).toBe(cifras('1', 100, 0, 2).d);
  expect(cifras('1', 100, 3, 1).d).not.toBe(cifras('1', 100, 3, 2).d);
  expect(cifras('45', 40, 3).ancho).toBe(cifras('45', 40, 0).ancho);
});

it('avisa si falta un dibujo', () => expect(() => cifras('B', 40)).toThrow());

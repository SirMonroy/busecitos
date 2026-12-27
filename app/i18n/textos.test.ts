import { expect, it } from 'vitest';
import es from './es.json';
import gl from './gl.json';

const huecos = (o: object) =>
  Object.entries(o).flatMap(([s, textos]) => Object.entries(textos as Record<string, string>).map(([k, v]) => `${s}.${k} ${(v.match(/\{\w+\}/g) ?? []).sort().join()}`));

it('los dos idiomas tienen los mismos textos, con los mismos datos y ninguno vacío', () => {
  expect(huecos(gl)).toEqual(huecos(es));
  for (const idioma of [es, gl]) for (const s of Object.values(idioma)) for (const v of Object.values(s)) expect(v.trim()).not.toBe('');
});

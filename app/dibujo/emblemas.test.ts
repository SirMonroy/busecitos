import { expect, it } from 'vitest';
import { enZona, type Emblema } from '../../core/lugares.ts';
import sitios from '../../data/emblemas.json' with { type: 'json' };
import { EMBLEMAS, ES_CATEDRAL, esIcono } from './emblemas.ts';

it('cada sitio conocido tiene su dibujo, está en la zona y no se repite', () => {
  for (const s of sitios as Emblema[]) {
    if (s.icono !== ES_CATEDRAL) expect(EMBLEMAS, s.es).toHaveProperty(s.icono);
    expect(enZona(s), s.es).toBe(true);
  }
  expect(new Set(sitios.map((s) => s.es)).size).toBe(sitios.length);
});

it('un icono guardado que no existe no vale', () => {
  expect(esIcono('casa')).toBe(true);
  for (const x of ['toString', 'nada', undefined]) expect(esIcono(x)).toBe(false);
});

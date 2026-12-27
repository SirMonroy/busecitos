import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { convertir } from './convertir.ts';
import overrides from './overrides.json' with { type: 'json' };
import { validar } from './validar.ts';
import { abrirGtfs } from './zip.ts';

const { horario, meta } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const HOY = '20261227';

it('acepta el horario real, con y sin versión anterior', () => {
  expect(validar(horario, meta, null, HOY)).toEqual([]);
  expect(validar(horario, meta, meta, HOY)).toEqual([]);
});

it('rechaza un horario vacío', () => {
  expect(validar({ ...horario, viajes: [] }, { ...meta, viajes: 0 }, meta, HOY)[0]).toMatch('vacío');
});

it('rechaza un horario caducado, pero no el último día', () => {
  expect(validar(horario, meta, meta, '20280101')[0]).toMatch('caducado');
  expect(validar(horario, meta, meta, '20271231')).toEqual([]);
});

it('rechaza si pierde más del 20 % de los viajes, y no antes', () => {
  expect(validar(horario, { ...meta, viajes: 800 }, { ...meta, viajes: 1000 }, HOY)).toEqual([]);
  expect(validar(horario, { ...meta, viajes: 799 }, { ...meta, viajes: 1000 }, HOY)[0]).toMatch('de 1000 a 799');
});

it('rechaza un calendario roto aunque no falten viajes', () => {
  const servicios = horario.servicios.map((s) => ({ ...s, dias: '1111100', mas: [] }));
  expect(validar({ ...horario, servicios }, meta, meta, HOY)[0]).toMatch('20261227');
});

it('rechaza paradas fuera de Santiago', () => {
  expect(validar({ ...horario, paradas: [...horario.paradas, ['999999', 'Lejos', 0, 0]] }, meta, meta, HOY)[0]).toMatch('999999');
});

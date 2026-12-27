import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir } from './convertir.ts';
import overrides from './overrides.json' with { type: 'json' };
import { validar } from './validar.ts';
import { abrirGtfs } from './zip.ts';

const { horario, meta } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const publicado = { horario, meta };
const HOY = '20261227';

it('acepta el horario real, con y sin versión anterior', () => {
  expect(validar(horario, meta, null, HOY)).toEqual([]);
  expect(validar(horario, meta, publicado, HOY)).toEqual([]);
});

it('rechaza un horario vacío', () => {
  expect(validar({ ...horario, viajes: [] }, { ...meta, viajes: 0 }, publicado, HOY)[0]).toMatch('vacío');
});

it('rechaza un horario caducado, pero no el último día', () => {
  expect(validar(horario, meta, publicado, '20280101')[0]).toMatch('caducado');
  expect(validar(horario, meta, publicado, '20271231')).toEqual([]);
});

it('rechaza si pierde más del 20 % de los viajes, y no antes', () => {
  expect(validar(horario, { ...meta, viajes: 800 }, { horario, meta: { ...meta, viajes: 1000 } }, HOY)).toEqual([]);
  expect(validar(horario, { ...meta, viajes: 799 }, { horario, meta: { ...meta, viajes: 1000 } }, HOY)[0]).toMatch('de 1000 a 799');
});

it('rechaza un calendario roto aunque no falten viajes', () => {
  const servicios = horario.servicios.map((s) => ({ ...s, dias: '1111100', mas: [] }));
  expect(validar({ ...horario, servicios }, meta, publicado, HOY)[0]).toMatch('20261227');
});

it('rechaza paradas fuera de Santiago', () => {
  expect(validar({ ...horario, paradas: [...horario.paradas, ['999999', 'Lejos', 0, 0]] }, meta, publicado, HOY)[0]).toMatch('999999');
});

describe('lo que falta respecto al horario publicado', () => {
  const linea = horario.lineas.findIndex((l) => l.nombre === '12');
  const suya = (g: (typeof horario.viajes)[number]) => horario.trayectos[g.trayecto]!.linea === linea;

  it('una línea que desaparece, aunque el total de viajes casi no cambie', () => {
    const sin = { ...horario, viajes: horario.viajes.filter((g) => !suya(g)) };
    expect(validar(sin, meta, publicado, HOY)).toEqual(['Desaparece la línea 12']);
    expect(validar(sin, meta, publicado, HOY, true)).toEqual([]); // alguien ha dicho que está bien
  });

  it('una línea que pierde más de la mitad de sus viajes', () => {
    const pocos = { ...horario, viajes: horario.viajes.map((g) => (suya(g) ? { ...g, salidas: g.salidas.slice(0, Math.floor(g.salidas.length / 3)) } : g)) };
    expect(validar(pocos, meta, publicado, HOY)).toEqual([expect.stringMatching(/^La línea 12 pierde demasiados viajes/)]);
  });

  it('más del 20 % de las paradas', () => {
    expect(validar(horario, { ...meta, paradas: 500 }, publicado, HOY)).toEqual(['Faltan paradas: de 759 a 500']);
  });

  it('aceptar el cambio no da por bueno un horario roto', () => {
    expect(validar(horario, meta, publicado, '20280101', true)[0]).toMatch('caducado');
  });
});

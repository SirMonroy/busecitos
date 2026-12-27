import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir } from '../data/convertir.ts';
import overrides from '../data/overrides.json' with { type: 'json' };
import { abrirGtfs } from '../data/zip.ts';
import { crearIndice, lineasDeParada } from './horario.ts';
import { buscarParadas, metros, paradasCercanas } from './paradas.ts';

const { horario } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const ids = (texto: string) => buscarParadas(horario, texto).map(([id]) => id);

describe('buscador', () => {
  it('no distingue tildes ni mayúsculas', () => {
    expect(ids('hospital clinico')[0]).toBe('000278');
    expect(ids('HOSPITAL CLÍNICO')).toEqual(ids('hospital clinico'));
    expect(ids('fontinas')).toHaveLength(3);
    expect(ids('fontinas')).toEqual(ids('Fontiñas'));
  });
  it('encuentra por código, con o sin ceros', () => {
    expect(ids('000599')).toEqual(['000599']);
    expect(ids('599')[0]).toBe('000599');
  });
  it('las palabras valen en cualquier orden y a medias', () => {
    expect(ids('14 senra')).toContain('000599');
    expect(ids('sen')).toContain('000599');
  });
  it('pone delante las que empiezan por lo escrito', () => expect(buscarParadas(horario, 'senra')[0]![1]).toMatch(/^Senra/));
  it('no falla con símbolos ni sin resultados', () => {
    expect(ids('')).toEqual([]);
    expect(ids('(')).toEqual([]);
    expect(ids('Vigo Samil')).toEqual([]);
    expect(ids('hórreo (parlamento').length).toBeGreaterThan(0);
  });
});

describe('cercanas', () => {
  it('calcula distancias a escala de ciudad', () => {
    // Catedral - Hospital Clínico, con la fórmula del semiverseno
    expect(metros(42.8806, -8.5446, 42.8697, -8.5642)).toBeCloseTo(2003, -2);
    expect(metros(42.88, -8.54, 42.88, -8.54)).toBe(0);
  });
  it('ordena por distancia y respeta el radio', () => {
    const [, , lat, lon] = horario.paradas.find(([id]) => id === '000599')!;
    const cerca = paradasCercanas(horario, lat, lon);
    expect(cerca[0]!.parada[0]).toBe('000599');
    expect(cerca[0]!.distancia).toBe(0);
    expect(cerca).toHaveLength(5);
    expect(cerca.map((c) => c.distancia)).toEqual(cerca.map((c) => c.distancia).sort((a, b) => a - b));
    expect(paradasCercanas(horario, 42.24, -8.72)).toEqual([]); // Vigo
  });
});

it('líneas de una parada, sin las que solo terminan en ella', () => {
  const lineas = (id: string) => lineasDeParada(crearIndice(horario), id).map((l) => l.nombre);
  expect(lineas('000599')).toEqual(['1', '3', '4', '5', '9', '10', '12', 'C2', 'C4']);
});

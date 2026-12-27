import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { convertir, type Overrides } from '../data/convertir.ts';
import { abrirGtfs } from '../data/zip.ts';
import { salidasDeLinea } from './lineas.ts';

const leer = (ruta: string) => readFileSync(new URL(ruta, import.meta.url));
const { horario } = convertir(abrirGtfs(new Uint8Array(leer('../fixtures/gtfs-2026-12-25.zip'))), JSON.parse(leer('../data/overrides.json').toString()) as Overrides);
const id = (nombre: string) => horario.lineas.find((l) => l.nombre === nombre)!.id;
const total = (nombre: string, fecha: string) => salidasDeLinea(horario, id(nombre), fecha).reduce((n, t) => n + t.salidas.length, 0);

test('todas las líneas salen en laborable, en orden y sin horas repetidas', () => {
  for (const linea of horario.lineas) {
    const trayectos = salidasDeLinea(horario, linea.id, '20261228');
    expect(trayectos.length, linea.nombre).toBeGreaterThan(0);
    for (const { salidas, paradas } of trayectos) {
      expect(paradas.length).toBeGreaterThan(1);
      expect(salidas).toEqual([...new Set(salidas)].sort((a, b) => a - b));
    }
  }
});

test('la 12 no sale en domingo, y el 1 de enero va como festivo', () => {
  expect(total('12', '20261228')).toBeGreaterThan(0);
  expect(total('12', '20261227')).toBe(0);
  expect(total('12', '20270101')).toBe(0);
});

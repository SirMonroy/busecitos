import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { convertir } from '../data/convertir.ts';
import overrides from '../data/overrides.json' with { type: 'json' };
import { abrirGtfs } from '../data/zip.ts';
import llegadasSenra from '../fixtures/llegadas-000599.json' with { type: 'json' };
import { horaCorta } from './fechas.ts';
import { crearIndice, pasosDelDia } from './horario.ts';
import { leerLlegadas, proximos } from './llegadas.ts';
import { proximaParada, recorridoDe } from './recorrido.ts';

const { horario } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const indice = crearIndice(horario);
const SENRA = '000599';
const AHORA = 1798369060; // domingo 27-12-2026, 11:57:40

it('da todas las paradas del bus, de la cabecera al final, con la hora de cada una', () => {
  const bus = proximos(indice, SENRA, AHORA, leerLlegadas(llegadasSenra))[0]!;
  const r = recorridoDe(indice, bus.clave, SENRA)!;
  expect([r.linea.nombre, r.destino]).toEqual(['10', 'Puerto de Conxo']);
  expect(r.paradas[0]!.parada[0]).toBe('000248'); // Sigüeiro
  expect(horaCorta(r.paradas[0]!.hora)).toBe('11:30');
  expect(r.paradas[r.aqui]!.parada[1]).toBe('Senra nº 14');
  expect(horaCorta(r.paradas[r.aqui]!.hora)).toBe('12:00');
});

it('coincide con el horario de cada parada, también en los circulares que pasan dos veces', () => {
  for (const fecha of ['20261228', '20270328', '20271031']) {
    for (const [stopId] of horario.paradas.filter((_, i) => i % 40 === 0 || _[0] === SENRA)) {
      for (const p of pasosDelDia(indice, stopId, fecha)) {
        const r = recorridoDe(indice, `${p.fecha}_${p.viaje}_${p.hora}`, stopId)!;
        expect(r.paradas[r.aqui]).toMatchObject({ parada: { 0: stopId }, hora: p.hora });
        expect(r.aqui === r.paradas.length - 1).toBe(p.final);
      }
    }
  }
});

it('un viaje que no está en el horario, o una clave rota, no tiene recorrido', () => {
  expect(recorridoDe(indice, '20261227_000010_100001_999999_1798369230', SENRA)).toBeNull();
  expect(recorridoDe(indice, 'nada', SENRA)).toBeNull();
});

it('sabe por qué parada va el bus, contando su retraso', () => {
  const bus = proximos(indice, SENRA, AHORA, leerLlegadas(llegadasSenra))[0]!;
  const r = recorridoDe(indice, bus.clave, SENRA)!;
  const salida = r.paradas[0]!.hora;
  expect(proximaParada(r, 0, salida - 1)).toBeNull();
  expect(proximaParada(r, 120, salida + 60)).toBeNull(); // con 2 min de retraso aún no ha salido
  const retraso = bus.hora - r.paradas[r.aqui]!.hora;
  expect(r.aqui - proximaParada(r, retraso, AHORA)! + 1).toBe(3); // Virxe da Cerca, Fonte de San Antonio y Senra
  expect(proximaParada(r, retraso, bus.hora)).toBe(r.aqui);
  expect(proximaParada(r, 0, salida + 86400)).toBe(r.paradas.length);
});

import { expect, it } from 'vitest';
import { aInstante, diaSemana, enMadrid, horaCorta, sumarDias } from './fechas.ts';

const utc = (iso: string) => Date.parse(iso) / 1000;

it('convierte entre reloj de Santiago e instante, en invierno y en verano', () => {
  expect(aInstante('20261226', 23 * 3600)).toBe(utc('2026-12-26T22:00:00Z'));
  expect(aInstante('20270811', 8 * 3600)).toBe(utc('2027-08-11T06:00:00Z'));
  expect(enMadrid(utc('2026-12-26T23:30:00Z'))).toEqual({ fecha: '20261227', segundos: 1800 });
});

it('admite horas de 24:00 o más', () => {
  expect(aInstante('20261231', 25 * 3600)).toBe(utc('2027-01-01T00:00:00Z'));
});

it('cambio de hora de marzo: 1:30 normal, 2:30 no existe, 3:30 ya en verano', () => {
  expect(aInstante('20270328', 1.5 * 3600)).toBe(utc('2027-03-28T00:30:00Z'));
  expect(horaCorta(aInstante('20270328', 2.5 * 3600))).toBe('03:30');
  expect(aInstante('20270328', 3.5 * 3600)).toBe(utc('2027-03-28T01:30:00Z'));
});

it('cambio de hora de octubre: de las 2:30 repetidas toma la primera', () => {
  expect(aInstante('20271031', 1.5 * 3600)).toBe(utc('2027-10-30T23:30:00Z'));
  expect(aInstante('20271031', 2.5 * 3600)).toBe(utc('2027-10-31T00:30:00Z'));
  expect(aInstante('20271031', 3.5 * 3600)).toBe(utc('2027-10-31T02:30:00Z'));
});

it('suma días y calcula el día de la semana', () => {
  expect(sumarDias('20261231', 1)).toBe('20270101');
  expect(sumarDias('20270301', -1)).toBe('20270228');
  expect(sumarDias('20270328', 1)).toBe('20270329');
  expect([diaSemana('20261228'), diaSemana('20261227')]).toEqual([0, 6]);
});

it('la hora corta trunca los segundos', () => {
  expect(horaCorta(utc('2026-12-26T21:59:59Z'))).toBe('22:59');
});

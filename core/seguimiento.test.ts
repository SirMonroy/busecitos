import { expect, it } from 'vitest';
import type { Llegada } from './llegadas.ts';
import { describir, momentos, paradasQueMirar, ponerAlDia, proximaRevision, situacion, type BusSeguido, type Retraso, type ViajeSeguido } from './seguimiento.ts';

// Cinco minutos andando, un bus de la parada a (1000) a la d (1600) y otro de la d (1900) a la f (2500).
const uno: BusSeguido = { linea: 'L1', viaje: 'v1', fecha: '20261228', andar: 300, paradas: [['a', 1000], ['b', 1200], ['c', 1400], ['d', 1600]] };
const dos: BusSeguido = { linea: 'L2', viaje: 'v2', fecha: '20261228', andar: 60, paradas: [['d', 1900], ['e', 2200], ['f', 2500]] };
const viaje: ViajeSeguido = { buses: [uno, dos] };
const nada = [null, null];
const con = (segundos: number, visto: number): Retraso => ({ segundos, visto });
const llegada = (b: BusSeguido, prevista: number, estimada: number, bus = true): Llegada => ({ viaje: b.viaje, fecha: b.fecha, destino: 'x', prevista, estimada, bus });

it('va pasando de esperar a ir dentro, al transbordo y al final, contando las paradas que quedan', () => {
  const pasos = [900, 1000, 1200, 1500, 1700, 1900, 2300, 2500].map((ahora) => {
    const { fase, bus, quedan } = situacion(viaje, nada, ahora);
    return `${fase} ${bus} ${quedan}`;
  });
  expect(pasos).toEqual(['esperar 0 3', 'abordo 0 3', 'abordo 0 2', 'abordo 0 1', 'esperar 1 2', 'abordo 1 2', 'abordo 1 1', 'fin 1 0']);
});

it('el retraso mueve las horas, y solo es "directo" si se acaba de ver', () => {
  expect(situacion(viaje, [con(120, 990), null], 1050)).toMatchObject({ fase: 'esperar', hora: 1120, fuente: 'directo' });
  expect(situacion(viaje, [con(120, 900), null], 1050)).toMatchObject({ hora: 1120, fuente: 'sin-directo' });
  expect(situacion(viaje, nada, 950)).toMatchObject({ hora: 1000, fuente: 'horario' });
});

it('si el segundo bus sale antes de bajar del primero, el transbordo se ha perdido', () => {
  const tarde = [con(400, 1990), con(0, 1990)];
  expect(momentos(viaje, tarde, 1700)).toContain('peligra');
  expect(situacion(viaje, tarde, 2010)).toMatchObject({ fase: 'perdido', bus: 1 });
  expect(momentos(viaje, tarde, 2010)).toEqual(['perdido']);
});

it('avisa de salir, de que llega y de bajar', () => {
  expect(momentos(viaje, nada, 500)).toEqual([]);
  expect(momentos(viaje, nada, 580)).toEqual(['sal']); // 5 min andando y 2 de margen
  expect(momentos(viaje, nada, 820)).toEqual(['llega', 'sal']);
  expect(momentos(viaje, nada, 1100)).toEqual([]);
  expect(momentos(viaje, nada, 1450)).toEqual([]);
  expect(momentos(viaje, nada, 1480)).toEqual(['baja']);
  expect(momentos(viaje, [con(0, 1000), null], 1300)).toEqual(['pista']);
  expect(momentos(viaje, nada, 2500)).toEqual(['fin']);
});

it('coge el retraso de la parada de subir o, cuando ya ha pasado, de la de bajar; si desaparece, conserva el último', () => {
  const de = (mapa: Record<string, Llegada[]>) => (id: string) => mapa[id] ?? null;
  expect(ponerAlDia(viaje, nada, de({ a: [llegada(uno, 1000, 1060)], d: [llegada(uno, 1600, 1700), llegada(dos, 1900, 1900, false)] }), 950)).toEqual([con(60, 950), null]);
  expect(ponerAlDia(viaje, [con(60, 950), null], de({ a: [], d: [llegada(uno, 1600, 1700)] }), 1100)).toEqual([con(100, 1100), null]);
  expect(ponerAlDia(viaje, [con(60, 950), null], de({ a: [], d: [] }), 1100)).toEqual([con(60, 950), null]);
});

it('solo consulta las paradas que hacen falta', () => {
  expect(paradasQueMirar(viaje, situacion(viaje, nada, 900))).toEqual(['a', 'd']);
  expect(paradasQueMirar(viaje, situacion(viaje, nada, 1100))).toEqual(['d', 'd']);
  expect(paradasQueMirar(viaje, situacion(viaje, nada, 2600))).toEqual([]);
});

it('duerme si falta mucho; si no, mira cada 30 s o justo cuando cambia algo', () => {
  expect(proximaRevision(viaje, nada, -5000)).toBe(-20); // 10 min antes de tener que salir
  expect(proximaRevision(viaje, nada, 700)).toBe(730);
  expect(proximaRevision(viaje, nada, 810)).toBe(820);
  expect(proximaRevision(viaje, nada, 1190)).toBe(1200);
  for (let t = -5000; t < 2500; t = proximaRevision(viaje, nada, t)) expect(proximaRevision(viaje, nada, t)).toBeGreaterThan(t);
});

it('escribe lo que toca', () => {
  const d = (ahora: number) => describir(viaje, situacion(viaje, nada, ahora), (l) => l, (p) => p);
  expect(d(900)).toEqual({ titulo: ['esperar', { linea: 'L1', hora: '01:16' }], texto: ['sube', { parada: 'a' }] });
  expect(d(1100)).toEqual({ titulo: ['quedan', { n: 3 }], texto: ['baja', { parada: 'd', hora: '01:26' }] });
  expect(d(1500).titulo).toEqual(['queda_una', { n: 1 }]);
});

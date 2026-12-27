import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir } from '../data/convertir.ts';
import overrides from '../data/overrides.json' with { type: 'json' };
import { abrirGtfs } from '../data/zip.ts';
import { aInstante, horaCorta } from './fechas.ts';
import { crearIndice, pasosDelDia, proximasSalidas, serviciosActivos } from './horario.ts';

const { horario } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const indice = crearIndice(horario);
const SIGUEIRO = '000248'; // cabecera de la línea 10

const viajesDel = (fecha: string) => {
  const activos = serviciosActivos(horario, fecha);
  return horario.viajes.filter((g) => activos.has(g.servicio)).reduce((n, g) => n + g.salidas.length, 0);
};
const linea10 = (fecha: string) =>
  pasosDelDia(indice, SIGUEIRO, fecha).filter((p) => p.linea.nombre === '10' && !p.final).map((p) => horaCorta(p.hora));
const cada = (desde: number, hasta: number, salto: number) => {
  const horas: string[] = [];
  for (let m = desde; m <= hasta; m += salto) horas.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return horas;
};

// Cifras obtenidas del GTFS con otro programa, antes de escribir este.
it.each([
  ['laborable', '20261228', 1120],
  ['sábado', '20270102', 783],
  ['domingo', '20261227', 589],
  ['1 de enero', '20270101', 494],
  ['Reyes', '20270106', 578],
  ['laborable de agosto', '20270811', 998],
  ['sábado de agosto', '20270814', 802],
  ['fuera del periodo', '20280101', 0],
])('viajes en %s', (_, fecha, viajes) => {
  expect(viajesDel(fecha)).toBe(viajes);
});

describe('línea 10 desde Sigüeiro, como en bus.stela.gal', () => {
  it('laborable', () => expect(linea10('20261228')).toEqual(cada(390, 1350, 30)));
  it('sábado', () => expect(linea10('20261226')).toEqual(cada(390, 1290, 60)));
  it('domingo', () => expect(linea10('20270103')).toEqual(cada(450, 1290, 60)));
  it('Reyes va como domingo', () => expect(linea10('20270106')).toEqual(linea10('20270103')));
});

describe('próximas salidas', () => {
  it('sin más buses hoy, da el primero de mañana', () => {
    const ahora = aInstante('20261226', 23 * 3600 + 55 * 60);
    const [primera] = proximasSalidas(indice, SIGUEIRO, ahora);
    expect(primera!.fecha).toBe('20261227');
    expect(primera!.hora).toBeGreaterThan(ahora);
  });

  it('pasa de un día a otro en orden y sin repetir', () => {
    const lista = proximasSalidas(indice, SIGUEIRO, aInstante('20261228', 22 * 3600), 60);
    expect(lista).toHaveLength(60);
    expect(lista.map((p) => p.hora)).toEqual(lista.map((p) => p.hora).sort((a, b) => a - b));
    expect(new Set(lista.map((p) => p.viaje + p.fecha)).size).toBe(60);
  });

  it('ordena bien un viaje de ayer que pasa de las 24:00', () => {
    const viajes = [{ ...horario.viajes[0]!, servicio: 0, salidas: [24 * 3600 + 600, 26 * 3600], numeros: [1, 2] }];
    const siempre = { dias: '1111111', desde: '20261225', hasta: '20271231', mas: [], menos: [] };
    const h = { ...horario, viajes, servicios: [siempre] };
    const parada = h.paradas[h.trayectos[viajes[0]!.trayecto]!.paradas[0]!]![0];
    const lista = proximasSalidas(crearIndice(h), parada, aInstante('20261228', 300), 3);
    expect(lista.map((p) => [p.fecha, horaCorta(p.hora)])).toEqual([['20261227', '00:10'], ['20261227', '02:00'], ['20261228', '00:10']]);
  });

  it('no ofrece buses que terminan en la parada', () => {
    const [grupo] = horario.viajes;
    const t = horario.trayectos[grupo!.trayecto]!;
    const ultima = horario.paradas[t.paradas.at(-1)!]![0];
    expect(pasosDelDia(indice, ultima, '20261228').some((p) => p.final)).toBe(true);
    expect(proximasSalidas(indice, ultima, aInstante('20261228', 0), 500).some((p) => p.final)).toBe(false);
  });

  it('parada desconocida o periodo terminado: lista vacía', () => {
    expect(proximasSalidas(indice, '999999', aInstante('20261228', 0))).toEqual([]);
    expect(proximasSalidas(indice, SIGUEIRO, aInstante('20280102', 0))).toEqual([]);
  });

  it('los buses nocturnos conservan su hora en los dos cambios de hora', () => {
    const nocturnos = (fecha: string) =>
      horario.paradas.flatMap(([id]) => pasosDelDia(indice, id, fecha)).filter((p) => p.destino.startsWith('Servicio nocturno'));
    for (const fecha of ['20270328', '20271031']) {
      const primero = Math.min(...nocturnos(fecha).map((p) => p.hora));
      const normal = Math.min(...nocturnos('20270321').map((p) => p.hora));
      expect(horaCorta(primero)).toBe(horaCorta(normal));
    }
  });
});

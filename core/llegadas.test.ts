import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir } from '../data/convertir.ts';
import overrides from '../data/overrides.json' with { type: 'json' };
import { abrirGtfs } from '../data/zip.ts';
import llegadasSenra from '../fixtures/llegadas-000599.json' with { type: 'json' };
import llegadasClinico from '../fixtures/llegadas-000278.json' with { type: 'json' };
import { aInstante, horaCorta } from './fechas.ts';
import { crearIndice, pasosDelDia } from './horario.ts';
import { leerLlegadas, minutosHasta, proximos, type Llegada } from './llegadas.ts';

const { horario } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const indice = crearIndice(horario);
const SENRA = '000599';
const CLINICO = '000278';
const AHORA = 1798369060; // domingo 27-12-2026, 11:57:40: cuando se guardaron las respuestas

const resumen = (stopId: string, directo: Llegada[] | null, ahora = AHORA, maximo?: number) =>
  proximos(indice, stopId, ahora, directo, maximo).map((p) => `${p.linea.nombre} ${p.directo ? `${minutosHasta(p.hora, ahora)} min` : horaCorta(p.hora)}`);

describe('próximos buses con una respuesta real', () => {
  it('mezcla el directo, los que aún no tienen bus y el horario de más tarde', () => {
    expect(resumen(SENRA, leerLlegadas(llegadasSenra), AHORA)).toEqual([
      '10 5 min', '9 8 min', '5 20 min', '1 21 min', '3 27 min', // en directo
      '1 12:45', '5 12:47', '10 13:00', '5 13:02', '4 13:05', '3 13:11', // sin bus; el 4 solo está en el horario
      '1 13:15',
    ]);
  });

  it('sin directo, todo sale del horario y nada va como directo', () => {
    const lista = proximos(indice, SENRA, AHORA, null);
    expect(lista).toHaveLength(12);
    expect(lista.some((p) => p.directo)).toBe(false);
    expect(horaCorta(lista[0]!.hora)).toBe('12:00');
  });

  it('no enseña los buses que terminan en la parada', () => {
    const lista = proximos(indice, CLINICO, AHORA, leerLlegadas(llegadasClinico));
    expect(lista.some((p) => p.destino === 'Hospital Clínico')).toBe(false);
    expect(lista.length).toBe(12);
  });

  it('usa los destinos corregidos', () => {
    const lista = proximos(indice, SENRA, AHORA, leerLlegadas(llegadasSenra));
    expect(lista.map((p) => p.destino)).toContain('Rocha Vella'); // la fuente dice "Rocha vella"
  });
});

describe('casos raros', () => {
  const paso = pasosDelDia(indice, SENRA, '20261227').find((p) => horaCorta(p.hora) === '12:15')!; // línea 1, sale a las 12:00
  const llegada = (cambios: Partial<Llegada>): Llegada =>
    ({ viaje: paso.viaje, fecha: paso.fecha, destino: paso.destino, prevista: paso.hora, estimada: paso.hora, bus: true, ...cambios });

  it('un viaje que ya salió y no está en el directo desaparece', () => {
    expect(resumen(SENRA, [], paso.salida + 60)).toContain('1 12:15');
    expect(resumen(SENRA, [], paso.salida + 301)).not.toContain('1 12:15');
    expect(resumen(SENRA, null, paso.salida + 301)).toContain('1 12:15'); // sin directo no se sabe: se enseña
  });

  it('un bus sin asignar que va tarde no enseña una hora pasada', () => {
    const [primero] = proximos(indice, SENRA, paso.hora + 60, [llegada({ bus: false, estimada: paso.hora + 240 })]);
    expect(primero).toMatchObject({ hora: paso.hora + 240, directo: false });
  });

  it('si la fuente cambia los números de viaje, cada bus sigue saliendo una sola vez', () => {
    const otros = leerLlegadas(llegadasSenra).map((l, i) => ({ ...l, viaje: l.viaje.replace(/\d+$/, String(90_000 + i)) }));
    expect(resumen(SENRA, otros)).toEqual(resumen(SENRA, leerLlegadas(llegadasSenra)));
    // Y con el trayecto también cambiado, por el destino.
    const nuevos = leerLlegadas(llegadasSenra).map((l, i) => ({ ...l, viaje: `${l.viaje.split('_')[0]}_999999_${i}` }));
    expect(resumen(SENRA, nuevos)).toEqual(resumen(SENRA, leerLlegadas(llegadasSenra)));
  });

  it('dos buses de la misma línea y hora no se confunden: cada paso se usa una vez, y con otro destino no vale', () => {
    const doble = [llegada({ estimada: paso.hora + 60 }), llegada({ viaje: '000001_100001_99999', estimada: paso.hora + 120 })];
    expect(proximos(indice, SENRA, AHORA, doble).filter((p) => p.directo)).toHaveLength(2);
    const otro = proximos(indice, SENRA, AHORA, [llegada({ viaje: '000001_999999_1', destino: 'Otro sitio' })]);
    expect(otro.some((p) => p.directo && p.destino === 'Otro sitio')).toBe(true);
    expect(otro.some((p) => !p.directo && p.clave.includes(paso.viaje))).toBe(true);
  });

  it('un bus que ya pasó se quita', () => {
    expect(resumen(SENRA, [llegada({ estimada: AHORA - 31 })])).not.toContain('1 0 min');
    expect(resumen(SENRA, [llegada({ estimada: AHORA - 29 })])[0]).toBe('1 0 min');
  });

  it('un viaje desconocido se enseña con los datos de la fuente; con una línea desconocida, no', () => {
    const viaje = (id: string) => llegada({ viaje: id, destino: 'Nuevo', estimada: AHORA + 60 });
    expect(proximos(indice, SENRA, AHORA, [viaje('000001_999999_1')])[0]).toMatchObject({ destino: 'Nuevo', directo: true });
    expect(proximos(indice, SENRA, AHORA, [viaje('000099_999999_1')]).some((p) => p.destino === 'Nuevo')).toBe(false);
  });

  it('en la cabecera de una circular distingue la salida de la llegada del mismo viaje', () => {
    const cabecera = '000417'; // línea C3
    const pasos = pasosDelDia(indice, cabecera, '20261227').filter((p) => p.linea.nombre === 'C3');
    const llega = pasos.find((p) => p.final)!;
    const sale = pasos.find((p) => !p.final && p.viaje === llega.viaje)!;
    expect(llega.hora).toBeGreaterThan(sale.hora);
    const l = (p: typeof sale): Llegada => ({ viaje: p.viaje, fecha: p.fecha, destino: p.destino, prevista: p.hora, estimada: p.hora + 60, bus: true });
    const lista = proximos(indice, cabecera, sale.hora - 60, [l(sale), l(llega)]).filter((p) => p.directo);
    expect(lista.map((p) => p.hora)).toEqual([sale.hora + 60]);
  });

  it('no repite ningún bus', () => {
    const lista = proximos(indice, SENRA, AHORA, leerLlegadas(llegadasSenra), 60);
    expect(new Set(lista.map((p) => p.clave)).size).toBe(60);
  });

  it('de madrugada, tras el último bus, enseña el primero del día siguiente', () => {
    const noche = aInstante('20261227', 23 * 3600 + 59 * 60);
    expect(proximos(indice, SENRA, noche, [])[0]!.hora).toBeGreaterThan(aInstante('20261228', 0));
  });
});

it.each([[29, 0], [31, 1], [89, 1], [91, 2], [-20, 0]])('a %i s, %i min', (s, min) => expect(minutosHasta(1000 + s, 1000)).toBe(min));

describe('respuestas rotas', () => {
  it('acepta una parada sin buses', () => expect(leerLlegadas([])).toEqual([]));
  it.each([[{}], [null], ['<html>'], [[null]], [[{ trip_id: 'x' }]], [[{ ...llegadasSenra[0], estimated: 'pronto' }]], [[{ ...llegadasSenra[0], bus: undefined }]]])(
    'rechaza %j', (dato) => expect(() => leerLlegadas(dato)).toThrow());
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir, type Gtfs, type Overrides } from './convertir.ts';
import { leerCsv } from './csv.ts';
import overrides from './overrides.json' with { type: 'json' };
import { abrirGtfs } from './zip.ts';

const real = abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url))));
const nada: Overrides = { lineas: {}, paradas: {}, destinos: {} };

const mini = (cambios: Partial<Gtfs> = {}): Gtfs => ({
  'routes.txt': 'route_id,route_short_name,route_long_name,route_color,route_text_color\n000001,1,Uno,FF0000,FFFFFF\n',
  'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon\n000002,"Praza, a",42.88,-8.54\n000001,Rúa,42.87,-8.55\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n000001,L,000001_010001_9,Fin,0,010001\n000001,L,000001_010001_3,Fin,0,010001\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n000001_010001_9,08:01:30,08:01:30,000002,2\n000001_010001_9,08:00:00,08:00:00,000001,1\n000001_010001_3,07:00:00,07:00:00,000001,1\n000001_010001_3,07:01:30,07:01:30,000002,2\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nL,1,1,1,1,1,0,0,20261225,20271231\n',
  'calendar_dates.txt': 'service_id,date,exception_type\nL,20270106,2\n',
  'feed_info.txt': 'feed_version,feed_start_date,feed_end_date\n2026-12-25,20261225,20271231\n',
  ...cambios,
});

describe('GTFS real', () => {
  const { horario, meta, avisos } = convertir(real, overrides);

  it('tiene las 20 líneas, 759 paradas y 2.965 viajes', () => {
    expect(meta).toMatchObject({ lineas: 20, paradas: 759, viajes: 2965, hasta: '20271231' });
    expect(horario.lineas.map((l) => l.nombre).sort()).toEqual(
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '12', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', '1A', '5A', '8A'].sort(),
    );
  });

  it('conserva los ceros de los identificadores de parada', () => {
    expect(horario.paradas.every(([id]) => /^\d{6}$/.test(id))).toBe(true);
  });

  it('reconstruye todas las horas y paradas originales', () => {
    const reconstruido = new Set<string>();
    for (const g of horario.viajes) {
      const t = horario.trayectos[g.trayecto]!;
      g.salidas.forEach((salida, i) => {
        let hora = salida;
        t.paradas.forEach((p, orden) => {
          if (orden > 0) hora += horario.perfiles[g.perfil]![orden - 1]!;
          reconstruido.add(`${horario.lineas[t.linea]!.id}_${t.id}_${g.numeros[i]} ${orden + 1} ${horario.paradas[p]![0]} ${hora}`);
        });
      });
    }
    const originales = leerCsv(real['stop_times.txt']).map((s) => {
      const [h, m, seg] = s.departure_time!.split(':').map(Number) as [number, number, number];
      return `${s.trip_id} ${s.stop_sequence} ${s.stop_id} ${h * 3600 + m * 60 + seg}`;
    });
    expect(originales).toHaveLength(102_996);
    expect(reconstruido.size).toBe(originales.length);
    expect(originales.filter((o) => !reconstruido.has(o))).toEqual([]);
  });

  it('aplica todas las correcciones y no deja nombres cortados', () => {
    expect(avisos).toEqual([]);
    const nombres = [...horario.lineas.map((l) => l.recorrido), ...horario.paradas.map((p) => p[1]), ...horario.trayectos.map((t) => t.destino)];
    const sospechosos = nombres.filter((n) => n.split('(').length !== n.split(')').length || /( -|\( .*)$/.test(n));
    expect(sospechosos).toEqual([]);
  });
});

describe('casos sueltos', () => {
  it('lee comillas, ordena las paradas del viaje y agrupa salidas en orden', () => {
    const { horario } = convertir(mini(), nada);
    expect(horario.paradas.map((p) => p[1])).toEqual(['Rúa', 'Praza, a']);
    expect(horario.perfiles).toEqual([[90]]);
    expect(horario.viajes).toEqual([{ trayecto: 0, perfil: 0, servicio: 0, salidas: [25200, 28800], numeros: [3, 9] }]);
    expect(horario.servicios[0]).toEqual({ dias: '1111100', desde: '20261225', hasta: '20271231', mas: [], menos: ['20270106'] });
  });

  it('admite servicios que solo existen en calendar_dates.txt', () => {
    const { horario } = convertir(mini({ 'calendar_dates.txt': 'service_id,date,exception_type\nX,20270101,1\n' }), nada);
    expect(horario.servicios[1]).toMatchObject({ dias: '0000000', mas: ['20270101'] });
  });

  it('avisa, sin corregir, si el nombre original ha cambiado', () => {
    const { horario, avisos } = convertir(mini(), { ...nada, lineas: { '000001': { de: 'Otro', a: 'Corregido' } } });
    expect(horario.lineas[0]!.recorrido).toBe('Uno');
    expect(avisos).toHaveLength(1);
  });

  it.each([
    ['parada desconocida', { 'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon\n000001,Rúa,42.87,-8.55\n' }],
    ['formato nuevo', { 'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n000001,L,abc,Fin,0,010001\n' }],
    ['sin paradas', { 'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' }],
  ])('se detiene ante: %s', (mensaje, cambios) => {
    expect(() => convertir(mini(cambios), nada)).toThrow(mensaje);
  });
});

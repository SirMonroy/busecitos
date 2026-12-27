import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertir } from '../data/convertir.ts';
import overrides from '../data/overrides.json' with { type: 'json' };
import { abrirGtfs } from '../data/zip.ts';
import { aInstante } from './fechas.ts';
import { crearIndice, pasosDelDia, proximasSalidas } from './horario.ts';
import { crearRed, esperaMayor, planificar, tiempoAndando, transbordoPeligra, horaEnDirecto, type Opcion, type Peticion, type TramoBus } from './planificador.ts';

const { horario } = convertir(abrirGtfs(new Uint8Array(readFileSync(new URL('../fixtures/gtfs-2026-12-25.zip', import.meta.url)))), overrides);
const red = crearRed(horario);
const indice = crearIndice(horario);

const LUNES = '20261228';
const SENRA = '000599';
const CLINICO = '000278';
const AEROPUERTO = '000321';
const INTERMODAL = '000691';
const CULTURA = '000683';
const OBRADOIRO = { lat: 42.88021, lon: -8.5455 };

const punto = (id: string) => {
  const [, , lat, lon] = horario.paradas.find((p) => p[0] === id)!;
  return { lat, lon };
};
const a = (hora: string, fecha = LUNES) => {
  const [h, m] = hora.split(':').map(Number);
  return aInstante(fecha, h! * 3600 + m! * 60);
};
const plan = (origen: string | Peticion['origen'], destino: string | Peticion['origen'], hora: number, modo: Peticion['modo'] = 'salir', andar = 15) => {
  const donde = (x: string | Peticion['origen']) => (typeof x === 'string' ? punto(x) : x);
  return planificar(red, { origen: donde(origen), destino: donde(destino), hora, modo, andarMaximo: andar * 60 });
};
const buses = (o: Opcion) => o.tramos.filter((t): t is TramoBus => t.tipo === 'bus');

/** Cada tramo empieza donde y cuando se puede, y cada bus existe de verdad en el horario. */
function comprobar(o: Opcion, andar = 15) {
  o.tramos.forEach((t, i) => {
    expect(t.llega).toBeGreaterThanOrEqual(t.sale);
    const antes = o.tramos[i - 1];
    if (antes) expect(t.sale).toBeGreaterThanOrEqual(antes.llega);
    if (t.tipo !== 'bus') return;
    for (const [parada, hora] of [[t.sube, t.sale], [t.baja, t.llega]] as const) {
      expect(pasosDelDia(indice, parada[0], t.fecha).some((p) => p.viaje === t.viaje && p.hora === hora)).toBe(true);
    }
  });
  const lista = buses(o);
  lista.slice(1).forEach((b, i) => {
    const m = tiempoAndando(Math.hypot((b.sube[2] - lista[i]!.baja[2]) * 111_195, (b.sube[3] - lista[i]!.baja[3]) * 81_500));
    expect(b.sale - lista[i]!.llega).toBeGreaterThanOrEqual(120 + m - 3);
  });
  expect(o.andando).toBeLessThanOrEqual(andar * 60);
  expect(o.transbordos).toBe(lista.length - 1);
  expect(o.transbordos).toBeLessThanOrEqual(2);
}

describe('salir a una hora', () => {
  it('directo: coge el primer bus que sirve', () => {
    const { opciones } = plan(INTERMODAL, AEROPUERTO, a('10:00'), 'salir', 5);
    const o = opciones[0]!;
    comprobar(o, 5);
    expect(buses(o).map((b) => b.linea.nombre)).toEqual(['2']);
    expect(o.sale).toBeGreaterThanOrEqual(a('10:00'));
    // Ningún otro bus que salga después de las 10:00 llega antes al aeropuerto desde allí.
    const llegadas = pasosDelDia(indice, AEROPUERTO, LUNES).filter((p) => p.hora < o.llega && p.salida >= a('10:00'));
    expect(llegadas.filter((p) => pasosDelDia(indice, INTERMODAL, LUNES).some((q) => q.viaje === p.viaje && q.hora >= a('10:01') && q.hora < p.hora))).toEqual([]);
  });
  it('con transbordo, dejando tiempo para cambiar', () => {
    const { opciones } = plan(AEROPUERTO, CULTURA, a('10:00'), 'salir', 5);
    expect(opciones.length).toBeGreaterThan(0);
    opciones.forEach((o) => comprobar(o, 5));
    expect(opciones[0]!.transbordos).toBeGreaterThan(0);
  });
  it('como mucho tres opciones, distintas y con su motivo', () => {
    const { opciones } = plan(OBRADOIRO, CLINICO, a('09:00'));
    expect(opciones.length).toBeLessThanOrEqual(3);
    opciones.forEach((o) => comprobar(o));
    expect(new Set(opciones.map((o) => o.clave)).size).toBe(opciones.length);
    if (opciones.length > 1) opciones.forEach((o) => expect(o.motivos.length).toBeGreaterThan(0));
  });
  it('respeta lo que se quiere andar', () => {
    for (const andar of [5, 10, 20]) {
      const { opciones, ampliado } = plan(OBRADOIRO, AEROPUERTO, a('12:00'), 'salir', andar);
      opciones.forEach((o, i) => comprobar(o, ampliado && i === 0 ? 30 : andar));
    }
  });
  it('no hace bajar antes y andar para ganar unos segundos', () => {
    const { opciones } = plan('000410', CLINICO, a('17:00', '20261229'));
    expect(buses(opciones[0]!).at(-1)!.baja[0]).toBe(CLINICO);
    for (const o of opciones) expect(opciones.some((q) => q !== o && o.andando - q.andando >= 180 && q.transbordos <= o.transbordos && Math.abs(q.llega - o.llega) <= 120)).toBe(false);
  });
  it('de noche, antes que esperar al primer bus de mañana, propone andar algo más y lo dice', () => {
    const { opciones, ampliado } = plan(AEROPUERTO, OBRADOIRO, a('23:00', '20261229'));
    expect(ampliado).toBe(true);
    comprobar(opciones[0]!, 30);
    expect(opciones[0]!.andando).toBeGreaterThan(900);
    expect(opciones[0]!.llega).toBeLessThan(a('23:59', '20261229'));
    // La que sí respeta lo pedido queda detrás, y sin pasar la noche en la estación.
    comprobar(opciones[1]!);
    expect(esperaMayor(opciones[1]!)).toBeLessThanOrEqual(3600);
  });
  it('si lo pedido ya da una ruta normal, no propone andar más', () => {
    expect(plan(OBRADOIRO, CLINICO, a('09:00')).ampliado).toBe(false);
  });
  it('de noche da el primer bus del día siguiente', () => {
    const { opciones } = plan(INTERMODAL, AEROPUERTO, a('23:59'), 'salir', 5);
    comprobar(opciones[0]!, 5);
    expect(buses(opciones[0]!)[0]!.fecha).toBe('20261229');
  });
});

describe('llegar a una hora', () => {
  it('llega a tiempo y sale lo más tarde posible', () => {
    const { opciones } = plan(INTERMODAL, AEROPUERTO, a('12:00'), 'llegar', 5);
    const o = opciones[0]!;
    comprobar(o, 5);
    expect(o.llega).toBeLessThanOrEqual(a('12:00'));
    // Saliendo un minuto más tarde ya no se llega.
    expect(plan(INTERMODAL, AEROPUERTO, o.sale + 60, 'salir', 5).opciones[0]!.llega).toBeGreaterThan(a('12:00'));
  });
  it('coincide con "salir" en viajes con transbordo', () => {
    for (const hora of ['09:00', '14:30', '20:15']) {
      const o = plan(AEROPUERTO, CULTURA, a(hora), 'llegar').opciones[0]!;
      comprobar(o);
      expect(o.llega).toBeLessThanOrEqual(a(hora));
      expect(plan(AEROPUERTO, CULTURA, o.sale).opciones[0]!.llega).toBeLessThanOrEqual(o.llega);
      expect(plan(AEROPUERTO, CULTURA, o.sale + 60).opciones[0]!.llega).toBeGreaterThan(a(hora));
    }
  });
});

describe('calidad de las propuestas', () => {
  const sitios = [OBRADOIRO, CLINICO, AEROPUERTO, INTERMODAL, CULTURA, '000107', '000138', '000409', '000660', '000293', '000280'];
  const planes = sitios.flatMap((o) => sitios.filter((d) => d !== o).flatMap((d) => (['salir', 'llegar'] as const).flatMap((modo) => ['08:15', '14:30', '21:00'].map((h) => plan(o, d, a(h), modo)))));

  it('ningún bus peor que ir andando', () => {
    for (const { opciones, andando, ampliado } of planes) {
      for (const o of opciones) {
        comprobar(o, ampliado && o === opciones[0] ? 30 : 15);
        if (!andando) continue;
        expect(o.andando).toBeLessThan(andando.andando);
        if (andando.andando <= 900) expect(o.llega - o.sale).toBeLessThan(andando.andando);
      }
    }
  });
  it('no hace bajar para volver a coger la misma línea', () => {
    for (const { opciones } of planes) for (const o of opciones) expect(buses(o).some((b, i, l) => b.linea === l[i - 1]?.linea)).toBe(false);
  });
  it('casi todos los viajes tienen propuesta', () => {
    expect(planes.filter((p) => !p.opciones.length && p.andando!.andando > 900)).toEqual([]);
  });
});

describe('casos límite', () => {
  it('mismo origen y destino', () => {
    expect(plan(SENRA, SENRA, a('10:00'))).toEqual({ estado: 'mismo-sitio', opciones: [], andando: null, ampliado: false });
  });
  it('sin ruta posible: solo dice cuánto es andando', () => {
    const vigo = { lat: 42.24, lon: -8.72 };
    const p = plan(vigo, SENRA, a('10:00'));
    expect(p.opciones).toEqual([]);
    expect(p.andando!.andando).toBeGreaterThan(3600);
  });
  it('fuera de las fechas del horario no inventa buses', () => {
    expect(plan(INTERMODAL, AEROPUERTO, a('10:00', '20290601')).opciones).toEqual([]);
  });
  it('dos sitios cercanos: propone ir andando', () => {
    const { andando } = plan(SENRA, '000410', a('10:00'));
    expect(andando).not.toBeNull();
    expect(andando!.andando).toBeLessThan(300);
  });
  it('en los cambios de hora las horas son las del cartel', () => {
    for (const fecha of ['20270328', '20271031']) {
      const { opciones } = plan(INTERMODAL, AEROPUERTO, a('10:00', fecha), 'salir', 5);
      comprobar(opciones[0]!, 5);
      const noche = plan(INTERMODAL, AEROPUERTO, a('00:30', fecha), 'salir', 5).opciones[0]!;
      comprobar(noche, 5);
    }
  });
  it('en la misma parada no hay que andar', () => {
    const b = proximasSalidas(indice, SENRA, a('10:01'), 1)[0]!;
    const { paradas } = horario.trayectos.find((t) => b.viaje.startsWith(`${b.linea.id}_${t.id}_`))!;
    const lista = paradas.map((p) => horario.paradas[p]![0]);
    const destino = lista[lista.indexOf(SENRA) + 8] ?? lista.at(-1)!;
    const o = plan(SENRA, destino, a('10:00'), 'salir', 1).opciones[0]!;
    comprobar(o, 1);
  });
});

it('va rápido', () => {
  const inicio = performance.now();
  for (const hora of ['08:00', '13:00', '18:00']) for (const modo of ['salir', 'llegar'] as const) plan(OBRADOIRO, AEROPUERTO, a(hora), modo, 30);
  const ms = (performance.now() - inicio) / 6;
  expect(ms).toBeLessThan(1000);
});

it('casa cada bus con el directo y avisa de los transbordos justos', () => {
  const [bus] = buses(plan(INTERMODAL, AEROPUERTO, a('10:00'), 'salir', 5).opciones[0]!);
  const llegada = { viaje: bus!.viaje, fecha: bus!.fecha, destino: bus!.destino, prevista: bus!.sale, estimada: bus!.sale + 90, bus: true };
  expect(horaEnDirecto([llegada], bus!, bus!.sale)).toBe(bus!.sale + 90);
  expect(horaEnDirecto([{ ...llegada, bus: false }], bus!, bus!.sale)).toBeNull();
  expect(horaEnDirecto([{ ...llegada, fecha: '20261229' }], bus!, bus!.sale)).toBeNull();
  expect(horaEnDirecto(null, bus!, bus!.sale)).toBeNull();
  // Con otro número de viaje vale si va por el mismo camino a la misma hora; el siguiente bus, no.
  const cambiado = { ...llegada, viaje: llegada.viaje.replace(/\d+$/, '99999') };
  expect(horaEnDirecto([cambiado], bus!, bus!.sale)).toBe(bus!.sale + 90);
  expect(horaEnDirecto([{ ...cambiado, prevista: bus!.sale + 300 }], bus!, bus!.sale)).toBeNull();
  expect(transbordoPeligra(1000, 100, 1160)).toBe(false);
  expect(transbordoPeligra(1000, 100, 1159)).toBe(true);
});

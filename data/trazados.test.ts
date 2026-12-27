import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Horario } from '../core/tipos.ts';
import { comprimir, descomprimir, type PuntoTrazado, type Trazados } from '../core/trazados.ts';
import { convertirTrazados, parteRecta, simplificarTrazado, sinRepetir } from './trazados.ts';

const leer = (nombre: string): unknown => JSON.parse(readFileSync(new URL(`../app/public/datos/${nombre}`, import.meta.url), 'utf8'));

it('se comprime y se recupera igual', () => {
  // El ejemplo de la documentación del formato.
  const puntos: PuntoTrazado[] = [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]];
  expect(comprimir(puntos)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  expect(descomprimir(comprimir(puntos))).toEqual(puntos);
  expect(() => descomprimir('_p~iF~ps|')).toThrow('trazado roto');
});

it('al simplificar se quitan los puntos de una recta y se conservan las esquinas y las vueltas', () => {
  const recta: PuntoTrazado[] = [[42.88, -8.54], [42.881, -8.54], [42.882, -8.54], [42.882, -8.538]];
  expect(simplificarTrazado(recta)).toEqual([recta[0], recta[2], recta[3]]);
  const circular: PuntoTrazado[] = [[42.88, -8.54], [42.89, -8.54], [42.88, -8.54]];
  expect(simplificarTrazado(circular)).toEqual(circular);
});

it('ordena los puntos, y avisa de lo que falta o se sale de la zona', () => {
  const lineas = [{ id: '000001', nombre: '1', recorrido: '', color: '', texto: '' }];
  const trayecto = (id: string) => ({ id, linea: 0, sentido: 0, destino: '', paradas: [] });
  const shapes = 'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nA,42.89,-8.54,10\nA,42.88,-8.54,9\nB,42.88,-8.54,1\nB,0,0,2\n';
  const { trazados, avisos } = convertirTrazados(shapes, { lineas, paradas: [], trayectos: ['A', 'B', 'C'].map(trayecto) });
  expect(trazados['000001']!.map(descomprimir)).toEqual([[[42.88, -8.54], [42.89, -8.54]]]);
  expect(avisos).toHaveLength(2);
});

it('reconoce los trayectos que solo unen paradas con rectas', () => {
  const [a, b, c]: PuntoTrazado[] = [[42.88, -8.54], [42.885, -8.54], [42.89, -8.54]];
  expect(parteRecta([a!, b!, c!], [a!, b!, c!])).toBe(1);
  expect(parteRecta([a!, b!, c!], [a!, c!])).toBe(0); // entre medias pasa por un punto que no es una parada
});

it('la vuelta por la misma calle no se repite, y un desvío sí se dibuja', () => {
  const ida: PuntoTrazado[] = [[42.88, -8.54], [42.89, -8.54]];
  const idaYVuelta: PuntoTrazado[] = [...ida, [42.88, -8.54]];
  expect(sinRepetir([idaYVuelta, ida, [...ida].reverse()]).map((t) => simplificarTrazado(t))).toHaveLength(1);
  const conDesvio = sinRepetir([ida, [[42.88, -8.54], [42.885, -8.54], [42.885, -8.53]]]);
  expect(conDesvio).toHaveLength(2);
  expect(conDesvio[1]!.at(-1)).toEqual([42.885, -8.53]);
});

it('lo publicado tiene el trazado de todas las líneas, y pasa cerca de todas sus paradas', () => {
  const horario = leer('horario.json') as Horario;
  const trazados = leer('trazados.json') as Trazados;
  expect(Object.keys(trazados).sort()).toEqual(horario.lineas.map((l) => l.id).sort());
  const lejos: string[] = [];
  horario.lineas.forEach((linea, i) => {
    const tramos = trazados[linea.id]!.map(descomprimir);
    for (const n of new Set(horario.trayectos.filter((t) => t.linea === i).flatMap((t) => t.paradas))) {
      const [id, , lat, lon] = horario.paradas[n]!;
      const xy = (p: PuntoTrazado) => [(p[1] - lon) * 81_600, (p[0] - lat) * 111_320] as const;
      const metros = Math.min(
        ...tramos.flatMap((tramo) =>
          tramo.slice(1).map((b, k) => {
            const [ax, ay] = xy(tramo[k]!);
            const [bx, by] = xy(b);
            const largo2 = (bx - ax) ** 2 + (by - ay) ** 2;
            const t = largo2 ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / largo2)) : 0;
            return Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
          }),
        ),
      );
      if (metros > 100) lejos.push(`línea ${linea.nombre}, parada ${id}: ${Math.round(metros)} m`);
    }
  });
  expect(lejos).toEqual([]);
});

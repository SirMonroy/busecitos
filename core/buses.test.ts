import { expect, it } from 'vitest';
import { leerBuses } from './buses.ts';

const bus = (id: string, posicion: object) => ({
  id,
  vehicle: { trip: { tripId: '000003_030012_1652', routeId: '000003' }, position: posicion, timestamp: '1798378546' },
});

it('lee los buses, con rumbo o sin él, y salta los incompletos', () => {
  const dato = { entity: [bus('bus-1', { latitude: 42.87, longitude: -8.57, bearing: 129.9 }), bus('bus-11', { latitude: 42.89, longitude: -8.42 }), bus('bus-2', { latitude: 42.89 }), null] };
  expect(leerBuses(dato)).toEqual([
    { id: 'bus-1', viaje: '000003_030012_1652', linea: '000003', lat: 42.87, lon: -8.57, rumbo: 129.9, hora: 1798378546 },
    { id: 'bus-11', viaje: '000003_030012_1652', linea: '000003', lat: 42.89, lon: -8.42, rumbo: null, hora: 1798378546 },
  ]);
});

it('de noche no hay buses y no es un error; un archivo roto sí', () => {
  expect(leerBuses({ entity: [] })).toEqual([]);
  for (const roto of [null, {}, [], { entity: 'x' }, { entity: [{ id: 'bus-1' }] }]) expect(() => leerBuses(roto)).toThrow();
});

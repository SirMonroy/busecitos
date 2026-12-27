/** Dónde está un bus ahora, según la fuente. */
export interface Bus {
  id: string;
  viaje: string; // trip_id
  linea: string; // id de la línea: "000010"
  lat: number;
  lon: number;
  rumbo: number | null; // grados desde el norte. Algunos buses no lo dicen
}

export interface BusFuente extends Bus {
  hora: number; // segundos Unix de su posición
}

/** Lo que responde /api/buses. La edad va en segundos: así no depende del reloj del móvil. */
export interface RespuestaBuses {
  buses: (Bus & { edad: number })[];
}

const numero = (x: unknown): number | null => (x === undefined || x === null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));

/** Lee vehicle-positions.json. Un bus incompleto se salta; si el archivo entero no tiene la forma esperada, falla. */
export function leerBuses(dato: unknown): BusFuente[] {
  const { entity } = (dato ?? {}) as { entity?: unknown };
  if (!Array.isArray(entity)) throw new Error('las posiciones no traen una lista de buses');
  const buses = entity.flatMap((e: { id?: unknown; vehicle?: Record<string, Record<string, unknown> | undefined> } | null): BusFuente[] => {
    const { trip, position, timestamp } = e?.vehicle ?? {};
    const [lat, lon, hora] = [numero(position?.latitude), numero(position?.longitude), numero(timestamp)];
    if (typeof e?.id !== 'string' || typeof trip?.tripId !== 'string' || typeof trip.routeId !== 'string' || lat === null || lon === null || hora === null) return [];
    return [{ id: e.id, viaje: trip.tripId, linea: trip.routeId, lat, lon, rumbo: numero(position?.bearing), hora }];
  });
  if (entity.length && !buses.length) throw new Error('ningún bus trae su posición');
  return buses;
}

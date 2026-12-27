// Único sitio con direcciones externas. Si el Concello publica feeds propios, se cambian aquí.
export const ENLACES = {
  datos: 'https://github.com/buses-compostela/buses-compostela.github.io',
  licencia: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
  codigo: 'https://github.com/SirMonroy/busecitos',
} as const;

const TIEMPO_REAL = 'https://manueldeprada.com/stela-gtfs-rt';

export const FUENTES = {
  gtfs: 'https://buses-compostela.github.io/gtfs.zip',
  llegadas: (stopId: string) => `${TIEMPO_REAL}/arrivals/${stopId}.json`,
  posiciones: `${TIEMPO_REAL}/vehicle-positions.json`,
  retrasos: `${TIEMPO_REAL}/trip-updates.json`,
  salud: `${TIEMPO_REAL}/health`,
} as const;

// Nos identifica ante los servidores de la comunidad y les da un contacto.
export const USER_AGENT = `Busecitos/0.1 (+${ENLACES.codigo})`;

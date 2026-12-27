// Único sitio con direcciones externas. Si el Concello publica feeds propios, se cambian aquí.
export const APP = 'https://busecitos.busecitos.workers.dev'; // donde está publicada

export const ENLACES = {
  datos: 'https://github.com/buses-compostela/buses-compostela.github.io',
  licencia: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
  codigo: 'https://github.com/SirMonroy/busecitos',
  mapa: 'https://openfreemap.org',
  calles: 'https://www.openstreetmap.org/copyright',
  direcciones: 'https://www.cartociudad.es',
} as const;

const TIEMPO_REAL = 'https://manueldeprada.com/stela-gtfs-rt';

export const FUENTES = {
  gtfs: 'https://buses-compostela.github.io/gtfs.zip',
  llegadas: (stopId: string) => `${TIEMPO_REAL}/arrivals/${stopId}.json`,
  posiciones: `${TIEMPO_REAL}/vehicle-positions.json`,
  retrasos: `${TIEMPO_REAL}/trip-updates.json`,
  salud: `${TIEMPO_REAL}/health`,
  // CartoCiudad (IGN y otros): callejero oficial, gratuito, CC BY 4.0. Solo lo usa el planificador.
  direcciones: 'https://www.cartociudad.es/geocoder/api/geocoder/candidates',
  direccion: 'https://www.cartociudad.es/geocoder/api/geocoder/find',
} as const;

// Las calles del mapa. Las pide el móvil directamente: si cambia el servidor, hay que cambiarlo también en app/public/_headers.
const TESELAS = 'https://tiles.openfreemap.org';

export const MAPA = {
  servidor: TESELAS,
  calles: `${TESELAS}/planet`,
  letras: `${TESELAS}/fonts/{fontstack}/{range}.pbf`,
} as const;

// Servidores de notificaciones de cada navegador. La dirección la da el móvil: el nuestro solo escribe a estos.
export const AVISADORES = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

// Nos identifica ante los servidores de la comunidad y les da un contacto.
export const USER_AGENT = `Busecitos/0.1 (+${ENLACES.codigo})`;

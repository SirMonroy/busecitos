/**
 * Los sitios conocidos del mapa. Siluetas de 32 x 32 rellenas con la regla "evenodd": lo que queda dentro de otra
 * forma es un hueco. "trazo" son las líneas de encima, del color del papel.
 */
export const EMBLEMAS = {
  catedral: { forma: 'M5 30 V13 L6 9 L8 2 L10 9 L11 13 V17 L16 11 L21 17 V13 L22 9 L24 2 L26 9 L27 13 V30 H19 V25.5 A3 3 0 0 0 13 25.5 V30 Z M7 15 H9 V20 H7 Z M23 15 H25 V20 H23 Z M16 16 L18 18.5 L16 21 L14 18.5 Z' },
  tren: { forma: 'M9 2 H23 A4 4 0 0 1 27 6 V21 A4 4 0 0 1 23.5 25 L27 30 H23 L19.5 25 H12.5 L9 30 H5 L8.5 25 A4 4 0 0 1 5 21 V6 A4 4 0 0 1 9 2 Z M9 6.5 V14.5 H23 V6.5 Z M9 18 H12.5 V21 H9 Z M19.5 18 H23 V21 H19.5 Z' },
  avion: { forma: 'M16 1.5 C17.8 1.5 18.7 3.8 18.7 6 V11.5 L30 18.5 V22 L18.7 18.7 V24.5 L22.5 27.5 V30.5 L16 28.8 L9.5 30.5 V27.5 L13.3 24.5 V18.7 L2 22 V18.5 L13.3 11.5 V6 C13.3 3.8 14.2 1.5 16 1.5 Z' },
  hospital: { forma: 'M3 3 H29 V29 H3 Z M13 7.5 V13 H7.5 V19 H13 V24.5 H19 V19 H24.5 V13 H19 V7.5 Z' },
  mercado: { forma: 'M6 3 H26 L30 11 V12.5 A3.5 3.5 0 0 1 23 12.5 A3.5 3.5 0 0 1 16 12.5 A3.5 3.5 0 0 1 9 12.5 A3.5 3.5 0 0 1 2 12.5 V11 Z M4.5 18.5 H27.5 V30 H4.5 Z M8.5 21.5 V26 H23.5 V21.5 Z' },
  parque: { forma: 'M16 1.5 A8 8 0 0 1 23.5 12 A6.5 6.5 0 0 1 20.5 23.5 H18 V30.5 H14 V23.5 H11.5 A6.5 6.5 0 0 1 8.5 12 A8 8 0 0 1 16 1.5 Z' },
  museo: { forma: 'M16 2 L30 9.5 V13 H2 V9.5 Z M5 15 H10 V24 H5 Z M13.5 15 H18.5 V24 H13.5 Z M22 15 H27 V24 H22 Z M2 26 H30 V30 H2 Z' },
  musica: { forma: 'M10 6 L28 2.5 V22.5 A4.8 4.2 0 1 1 24 18.5 V10 L14 12 V26 A4.8 4.2 0 1 1 10 22 Z' },
  baloncesto: { forma: 'M16 2 A14 14 0 0 1 16 30 A14 14 0 0 1 16 2 Z', trazo: 'M2 16 H30 M16 2 V30 M6.5 5 C12.5 11 12.5 21 6.5 27 M25.5 5 C19.5 11 19.5 21 25.5 27' },
  estadio: { forma: 'M16 5 C25 5 31 8 31 12.5 V20.5 C31 25 25 28 16 28 C7 28 1 25 1 20.5 V12.5 C1 8 7 5 16 5 Z M16 8.5 C9.5 8.5 6 10.5 6 12.5 C6 14.5 9.5 16.5 16 16.5 C22.5 16.5 26 14.5 26 12.5 C26 10.5 22.5 8.5 16 8.5 Z', trazo: 'M8 20 V25 M16 21 V27 M24 20 V25' },
  cultura: { forma: 'M1 28 V19 C6 7 12 6 16 13 C20 6 26 3 31 11 V28 Z', trazo: 'M1 25 C7 14 12 14 16 20 C20 13 26 11 31 18' },
  compras: { forma: 'M4 10 H28 L30 30 H2 Z M10 10 V8 A6 6 0 0 1 22 8 V10 H19 V8 A3 3 0 0 0 13 8 V10 Z', trazo: 'M11 15 A5 5 0 0 0 21 15' },
  universidad: { forma: 'M16 4 L31.5 11.5 L16 19 L0.5 11.5 Z M7 17.2 L16 21.7 L25 17.2 V23.5 C22 28 10 28 7 23.5 Z M27.5 15.5 L30 14.3 V24 H27.5 Z' },
  iglesia: { forma: 'M14.6 1 H17.4 V3.5 H20 V6 H17.4 V9 L24 14.5 V18.5 L30 21.5 V30.5 H19 V26 A3 3 0 0 0 13 26 V30.5 H2 V21.5 L8 18.5 V14.5 L14.6 9 V6 H12 V3.5 H14.6 Z M16 14 A2.3 2.3 0 0 0 16 18.6 A2.3 2.3 0 0 0 16 14 Z' },
  concha: { forma: 'M12 30 V26 C5 23 1 17.5 2 11 C5 4.5 10.5 2 16 2 C21.5 2 27 4.5 30 11 C31 17.5 27 23 20 26 V30 Z', trazo: 'M16 25 V7 M13 24.5 L9 8.5 M19 24.5 L23 8.5 M10.5 23 L5.5 14 M21.5 23 L26.5 14' },
  monte: { forma: 'M0.5 28 L12 6 L17.5 16 L21.5 10 L31.5 28 Z', trazo: 'M7.5 15.5 L11 18.5 L13.5 16 L16.5 18.5' },
} as const satisfies Record<string, { forma: string; trazo?: string }>;

export type IdEmblema = keyof typeof EMBLEMAS;

/** Los que se pueden elegir para una favorita. Dibujos de trazo de 24 x 24, como los de "Icono". */
export const ICONOS = {
  casa: 'M4 11 L12 4 L20 11 M6 9.5 V20 H18 V9.5 M10 20 V14.5 H14 V20',
  trabajo: 'M4 8 H20 V19 H4 Z M9 8 V5 H15 V8 M4 13 H20',
  estudios: 'M12 5 L22 10 L12 15 L2 10 Z M6.5 12.5 V17 C9 19.5 15 19.5 17.5 17 V12.5 M22 10 V15.5',
  corazon: 'M12 20 C5 15 3 11.5 3 8.5 A4.5 4.5 0 0 1 12 7 A4.5 4.5 0 0 1 21 8.5 C21 11.5 19 15 12 20 Z',
  estrella: 'M12 3.5 L14.6 9 L20.6 9.7 L16.2 13.8 L17.4 19.8 L12 16.8 L6.6 19.8 L7.8 13.8 L3.4 9.7 L9.4 9 Z',
  deporte: 'M2 12 H22 M6.5 6 V18 M17.5 6 V18',
  compras: 'M5 8.5 H19 L20 20 H4 Z M8.5 8.5 V7.5 A3.5 3.5 0 0 1 15.5 7.5 V8.5',
  cafe: 'M4 9 H17 V15 A4 4 0 0 1 13 19 H8 A4 4 0 0 1 4 15 Z M17 10.5 H18.5 A2.5 2.5 0 0 1 18.5 15.5 H17 M8 3 V5.5 M13 3 V5.5',
  salud: 'M9.5 4 H14.5 V9.5 H20 V14.5 H14.5 V20 H9.5 V14.5 H4 V9.5 H9.5 Z',
  fiesta: 'M4 4.5 H20 L12 13 Z M12 13 V20 M8 20 H16',
  musica: 'M9 17.5 A2.7 2.7 0 1 1 3.6 17.5 A2.7 2.7 0 1 1 9 17.5 V6 L19 4 V15.5 A2.7 2.7 0 1 1 13.6 15.5 A2.7 2.7 0 1 1 19 15.5',
  parque: 'M9 16.5 A5 5 0 0 1 6.5 8 A5.7 5.7 0 0 1 17.5 8 A5 5 0 0 1 15 16.5 Z M12 21.5 V12',
} as const;

export type IdIcono = keyof typeof ICONOS;
export const esIcono = (x: string | undefined): x is IdIcono => x !== undefined && Object.hasOwn(ICONOS, x);

/**
 * La fachada del Obradoiro, en 80 x 88: las dos torres con sus cuerpos, cúpula y linterna; la espadaña del centro con
 * el Apóstol; el ventanal, y la escalinata doble. Es simétrica: las piezas con "espejo" se repiten a la derecha.
 */
interface Pieza {
  d: string;
  color: 'piedra' | 'sombra' | 'hueco' | null; // null: solo la línea
  espejo?: true;
}

export const ANCHO = 80;
export const ALTO = 88;
export const COLORES_CATEDRAL = { piedra: '#FCE6B4', sombra: '#EDB34F', hueco: '#5A149E', linea: '#2B0A52' };

export const CATEDRAL: readonly Pieza[] = [
  // Torre
  { d: 'M7.5 82 V43 H26.5 V82 Z', color: 'piedra', espejo: true },
  { d: 'M9 40 V28 H25 V40 Z', color: 'piedra', espejo: true },
  { d: 'M11.7 40 V33 A2.3 2.3 0 0 1 16.3 33 V40 Z M17.7 40 V33 A2.3 2.3 0 0 1 22.3 33 V40 Z', color: 'hueco', espejo: true },
  { d: 'M6 43 V39.8 H28 V43 Z', color: 'sombra', espejo: true },
  { d: 'M8 25 L9.2 19 L10.4 25 Z M23.6 25 L24.8 19 L26 25 Z', color: 'sombra', espejo: true },
  { d: 'M11.6 25 V17.6 H22.4 V25 Z', color: 'piedra', espejo: true },
  { d: 'M15 25 V21 A2 2 0 0 1 19 21 V25 Z', color: 'hueco', espejo: true },
  { d: 'M7 28 V25 H27 V28 Z', color: 'sombra', espejo: true },
  { d: 'M11.6 15.6 C11.6 11.6 14 10 17 9.4 C20 10 22.4 11.6 22.4 15.6 Z', color: 'sombra', espejo: true },
  { d: 'M10.4 17.6 V15.4 H23.6 V17.6 Z', color: 'piedra', espejo: true },
  { d: 'M15 9.8 V6.8 C15 5.2 16 4.6 17 4.2 C18 4.6 19 5.2 19 6.8 V9.8 Z', color: 'piedra', espejo: true },
  { d: 'M17 4.2 V0.8 M15.6 2.2 H18.4', color: null, espejo: true },
  { d: 'M14.8 47.5 H19.2 V54 H14.8 Z M14.8 59.5 H19.2 V66 H14.8 Z', color: 'hueco', espejo: true },
  // Cuerpo central y espadaña
  { d: 'M26.5 82 V37 H53.5 V82 Z', color: 'piedra' },
  { d: 'M28 34 V28.5 C31.4 28 32.4 25.4 32.6 22 H47.4 C47.6 25.4 48.6 28 52 28.5 V34 Z', color: 'piedra' },
  { d: 'M33.4 22 V15.5 H46.6 V22 Z', color: 'piedra' },
  { d: 'M32 15.6 C35.6 15 37.4 12.4 40 8.4 C42.6 12.4 44.4 15 48 15.6 Z', color: 'sombra' },
  { d: 'M40 8.4 V4.6 M38.4 6.2 H41.6', color: null },
  { d: 'M37.4 31 V20.6 A2.6 2.6 0 0 1 42.6 20.6 V31 Z', color: 'hueco' },
  { d: 'M40 20.6 A1.3 1.3 0 0 1 40 23.2 A1.3 1.3 0 0 1 40 20.6 M38.6 30.4 L39.2 24.2 H40.8 L41.4 30.4 Z', color: 'piedra' },
  { d: 'M25.6 37 V34 H54.4 V37 Z', color: 'sombra' },
  // Ventanal
  { d: 'M34 51 V45.5 A6 6 0 0 1 46 45.5 V51 Z M34 53.2 H46 V64 H34 Z', color: 'hueco' },
  { d: 'M39.4 39.8 H40.6 V51 H39.4 Z M39.4 53.2 H40.6 V64 H39.4 Z M34 58 H46 V59.2 H34 Z', color: 'piedra' },
  { d: 'M30.4 39.5 V65', color: null, espejo: true },
  // Escalinata
  { d: 'M12 85 L29 68 H51 L68 85 Z', color: 'sombra' },
  { d: 'M20 85 L31 74 H49 L60 85 Z', color: 'piedra' },
  { d: 'M36.6 85 V80.4 A3.4 3.4 0 0 1 43.4 80.4 V85 Z', color: 'hueco' },
  { d: 'M3 85.6 H77', color: null },
];

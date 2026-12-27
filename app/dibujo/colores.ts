import type { Linea } from '../../core/tipos.ts';

export interface Colores {
  fondo: string; // el oficial, de routes.txt
  letra: string;
  onda: string; // adorno: nunca lleva texto encima
}

// Letra y onda de cada línea. La tabla y sus contrastes están en CLAUDE.md, apartado "Estilo".
const LETRA_Y_ONDA: Record<string, [string, string]> = {
  '1': ['#1C0018', '#A5E3EE'], '2': ['#FFA3D6', '#FF5A24'], '3': ['#22002E', '#FFB0DC'], '4': ['#5A149E', '#FF8FD0'],
  '5': ['#23107A', '#93E0F2'], '6': ['#6BF294', '#FF7A3D'], '7': ['#14003A', '#FFF04D'], '8': ['#FFF9B8', '#A5E65A'],
  '9': ['#5E0050', '#FF9AD0'], '10': ['#EDF53F', '#FF9BC9'], '12': ['#FBF36B', '#FF8A5C'], C1: ['#A80048', '#FFC93C'],
  C2: ['#9E0B2C', '#7BD8C4'], C3: ['#5414A6', '#C8F04E'], C4: ['#0A5C3C', '#FF9C7A'], C5: ['#98104C', '#FFD84D'],
  C6: ['#4A0E80', '#FF8F6B'], '1A': ['#07000A', '#A5E3EE'], '5A': ['#23107A', '#93E0F2'], '8A': ['#FFF9B8', '#A5E65A'],
};

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

export const contraste = (a: string, b: string) => {
  const [mayor, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (mayor! + 0.05) / (menor! + 0.05);
};

export function coloresDe(linea: Linea): Colores {
  const fondo = `#${linea.color}`;
  const [letra, onda] = LETRA_Y_ONDA[linea.nombre] ?? [];
  // Línea nueva, o que ha cambiado de color oficial: negro o blanco, lo que mejor se lea.
  if (!letra || !onda || contraste(fondo, letra) < 4.5) {
    const legible = contraste(fondo, '#17101A') > contraste(fondo, '#FFFFFF') ? '#17101A' : '#FFFFFF';
    return { fondo, letra: legible, onda: onda ?? '#FFC93C' };
  }
  return { fondo, letra, onda };
}

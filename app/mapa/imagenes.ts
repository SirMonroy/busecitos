import { EMBLEMAS, ICONOS, type IdEmblema, type IdIcono } from '../dibujo/emblemas.ts';

const ESCALA = 3; // para que se vean nítidos en las pantallas de los móviles
const LADO = 36; // px que ocupan en el mapa
const MARGEN = 2; // sitio para el borde

const COLORES = {
  claro: { papel: '#FFFFFF', tinta: '#17101A', sitio: '#5A149E' },
  oscuro: { papel: '#121014', tinta: '#F6F2F4', sitio: '#D3B0FF' },
};
export const ESCALA_IMAGENES = ESCALA;

/** Dibuja el icono "sitio/catedral/claro" o "favorita/casa/oscuro". null si no existe. */
export function dibujarIcono(nombre: string): ImageData | null {
  const [tipo, id, modo] = nombre.split('/') as ['sitio' | 'favorita', string, keyof typeof COLORES];
  const c = COLORES[modo];
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = LADO * ESCALA;
  const p = lienzo.getContext('2d');
  if (!p || !c) return null;
  p.scale(ESCALA, ESCALA);
  p.lineCap = p.lineJoin = 'round';

  if (tipo === 'sitio') {
    const { forma, trazo }: { forma: string; trazo?: string } = EMBLEMAS[id as IdEmblema];
    const silueta = new Path2D(forma);
    p.translate(MARGEN, MARGEN);
    p.strokeStyle = p.fillStyle = c.papel;
    p.lineWidth = 4;
    p.stroke(silueta); // borde de papel: se distingue sobre las calles
    p.fill(silueta); // y los huecos no dejan ver lo de debajo
    p.fillStyle = c.sitio;
    p.fill(silueta, 'evenodd');
    if (trazo) {
      p.lineWidth = 1.8;
      p.stroke(new Path2D(trazo));
    }
  } else {
    // Como el punto de una parada, pero más grande y con su dibujo dentro.
    p.beginPath();
    p.arc(LADO / 2, LADO / 2, LADO / 2 - MARGEN / 2, 0, 2 * Math.PI);
    p.fillStyle = c.tinta;
    p.strokeStyle = c.papel;
    p.lineWidth = MARGEN;
    p.fill();
    p.stroke();
    p.translate(LADO / 2 - 10, LADO / 2 - 10);
    p.scale(20 / 24, 20 / 24);
    p.lineWidth = 2.4;
    p.stroke(new Path2D(ICONOS[id as IdIcono]));
  }
  return p.getImageData(0, 0, lienzo.width, lienzo.height);
}

import { simplificar } from './paradas.ts';
import type { Punto } from './planificador.ts';
import type { Horario } from './tipos.ts';

/** Sitio conocido de data/sitios.json: en la parada que lleva su nombre o, si no la hay, con sus coordenadas. */
export type Sitio = { es: string; gl: string } & ({ parada: string } | Punto);

/** Sitio conocido que se dibuja en el mapa (data/emblemas.json), donde está el edificio y no su parada. */
export interface Emblema extends Punto {
  icono: string; // de EMBLEMAS, en app/dibujo/emblemas.ts
  es: string;
  gl: string;
  principal?: boolean; // se ve también de lejos
}

/** Una dirección encontrada por CartoCiudad. Las calles enteras no traen el punto: hay que pedirlo aparte. */
export interface Direccion {
  id: string;
  tipo: string;
  portal: number; // 0 si no tiene
  nombre: string;
  punto: Punto | null;
}

// Zona de los buses. Fuera de ella un resultado no sirve.
const ZONA = { sur: 42.8, norte: 43, oeste: -8.65, este: -8.38 };

export const enZona = ({ lat, lon }: Punto): boolean => lat >= ZONA.sur && lat <= ZONA.norte && lon >= ZONA.oeste && lon <= ZONA.este;

/** null si el sitio depende de una parada que ya no está en el horario. */
export function puntoDeSitio(sitio: Sitio, horario: Horario): Punto | null {
  if (!('parada' in sitio)) return { lat: sitio.lat, lon: sitio.lon };
  const parada = horario.paradas.find((p) => p[0] === sitio.parada);
  return parada ? { lat: parada[2], lon: parada[3] } : null;
}

export function buscarSitios(sitios: Sitio[], texto: string): Sitio[] {
  const palabras = simplificar(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return sitios.filter((s) => palabras.every((p) => simplificar(`${s.es} ${s.gl}`).includes(p)));
}

/**
 * CartoCiudad guarda "RUA FRANCO (DO)": con "calle del Franco" o "rúa do Franco" no encuentra nada, y con
 * "Franco" sí. Tampoco todos los números existen: el segundo intento es la calle sin número.
 */
export function intentosDeCalle(texto: string): string[] {
  const nombre = texto.trim().replace(/^(?:calle|r[uú]a|[cr]\/)\s+(?:(?:del?|do|da|dos|das|el|la|los|las|o|a|os|as)\s+)*/i, '');
  const sinNumero = nombre.replace(/[\s,]+(?:n[ºo°.]*\s*)?\d+\s*[a-z]?$/i, '');
  return [...new Set([nombre, sinNumero])].filter((x) => x.length > 1);
}

const numero = (x: unknown): number => (typeof x === 'number' || (typeof x === 'string' && x !== '') ? Number(x) : NaN);

/** Coordenadas de una respuesta de CartoCiudad. Sin ellas pone 0 o nada. */
export function leerPunto(dato: unknown): Punto | null {
  const { lat, lng } = (dato ?? {}) as Record<string, unknown>;
  const punto = { lat: numero(lat), lon: numero(lng) };
  return enZona(punto) ? punto : null;
}

/** Comprueba la respuesta de "candidates". Si no es una lista, falla; lo que esté incompleto o lejos se descarta. */
export function leerDirecciones(dato: unknown): Direccion[] {
  if (!Array.isArray(dato)) throw new Error('las direcciones no son una lista');
  return dato.flatMap((x: Record<string, unknown> | null) => {
    const { id, type, address, portalNumber, lat, lng } = x ?? {};
    if (typeof id !== 'string' || typeof type !== 'string' || typeof address !== 'string' || !id || !address) return [];
    const punto = leerPunto(x);
    if (!punto && (numero(lat) || numero(lng))) return []; // tiene punto, pero fuera de la zona
    return [{ id, tipo: type, portal: numero(portalNumber) || 0, nombre: address.replace(/,? \(?Santiago de Compostela\)?$/, ''), punto }];
  });
}

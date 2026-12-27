import type { Feature } from 'geojson';
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { MAPA } from '../../config.ts';
import type { Emblema } from '../../core/lugares.ts';
import type { Parada } from '../../core/tipos.ts';
import type { PuntoTrazado } from '../../core/trazados.ts';
import type { Idioma } from '../estado/ajustes.ts';
import type { IdIcono } from '../dibujo/emblemas.ts';

const CLARO = { papel: '#FFFFFF', tinta: '#17101A', suave: '#5C5560', agua: '#CFDDE4', verde: '#E6EEE2', edificio: '#EFEDF0', calle: '#DAD6DC', principal: '#C3BDC6', tren: '#A9A2AD', sitio: '#5A149E' };
const OSCURO: typeof CLARO = { papel: '#121014', tinta: '#F6F2F4', suave: '#B5AEB4', agua: '#1D2B33', verde: '#18211A', edificio: '#1E1B21', calle: '#322E36', principal: '#47414C', tren: '#5A5360', sitio: '#D3B0FF' };

export interface DatosMapa {
  /** Por dónde va cada línea. Con una sola elegida, solo la suya. */
  recorridos: readonly { color: string; puntos: PuntoTrazado[][] }[];
  unaLinea: boolean;
  paradas: readonly Parada[];
  sitios: readonly Emblema[];
  /** El icono de cada favorita que lo tenga, por código de parada. */
  iconos: Readonly<Record<string, IdIcono>>;
  idioma: Idioma; // el de los nombres de los sitios
  elegida: string | null;
  yo: { lat: number; lon: number } | null;
}

const punto = (lat: number, lon: number, id = '', datos = {}): Feature => ({ type: 'Feature', properties: { id, ...datos }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const conjunto = (features: Feature[]) => ({ type: 'geojson' as const, data: { type: 'FeatureCollection' as const, features } });
/** Un valor que crece con el zoom: [zoom, valor, zoom, valor...]. */
const segunZoom = (...pasos: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...pasos] as unknown as ExpressionSpecification;
const deClase = (...clases: string[]): ExpressionSpecification => ['in', ['get', 'class'], ['literal', clases]];

/**
 * El dibujo del mapa. Las calles vienen de OpenFreeMap (esquema de OpenMapTiles); las paradas, del horario guardado.
 * Por eso, sin conexión, faltan las calles pero no las paradas.
 */
export function estiloMapa(oscuro: boolean, { recorridos, unaLinea, paradas, sitios, iconos, idioma, elegida, yo }: DatosMapa): StyleSpecification {
  const c = oscuro ? OSCURO : CLARO;
  const modo = oscuro ? 'oscuro' : 'claro';
  const emblemas = conjunto(sitios.map((s) => punto(s.lat, s.lon, s.es, { nombre: s[idioma], imagen: `sitio/${s.icono}/${modo}`, principal: !!s.principal })));
  const favoritas = paradas.flatMap(([id, , lat, lon]) => (iconos[id] ? [punto(lat, lon, id, { imagen: `favorita/${iconos[id]}/${modo}` })] : []));
  const nombre: ExpressionSpecification = ['get', 'name']; // el de los letreros de la calle, en los dos idiomas
  const letra = { 'text-color': c.suave, 'text-halo-color': c.papel, 'text-halo-width': 1.5 };
  const calles = (id: string, clases: string[], color: string, ancho: ExpressionSpecification, minzoom = 0): LayerSpecification => ({
    id,
    type: 'line',
    source: 'calles',
    'source-layer': 'transportation',
    minzoom,
    filter: deClase(...clases),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': ancho },
  });
  return {
    version: 8,
    glyphs: MAPA.letras,
    sources: {
      calles: { type: 'vector', url: MAPA.calles },
      paradas: conjunto(paradas.map(([id, , lat, lon]) => punto(lat, lon, id))),
      recorridos: conjunto(
        recorridos.map(({ color, puntos }) => ({
          type: 'Feature',
          properties: { color },
          geometry: { type: 'MultiLineString', coordinates: puntos.map((linea) => linea.map(([lat, lon]) => [lon, lat])) },
        })),
      ),
      sitios: emblemas,
      // Aparte: si faltan las letras (sin conexión), los nombres no se llevan por delante los dibujos.
      'nombres-sitios': emblemas,
      favoritas: conjunto(favoritas),
      yo: conjunto(yo ? [punto(yo.lat, yo.lon)] : []),
    },
    layers: [
      { id: 'papel', type: 'background', paint: { 'background-color': c.papel } },
      { id: 'bosque', type: 'fill', source: 'calles', 'source-layer': 'landcover', filter: deClase('wood', 'grass'), paint: { 'fill-color': c.verde } },
      { id: 'parque', type: 'fill', source: 'calles', 'source-layer': 'park', paint: { 'fill-color': c.verde } },
      { id: 'agua', type: 'fill', source: 'calles', 'source-layer': 'water', paint: { 'fill-color': c.agua } },
      { id: 'rio', type: 'line', source: 'calles', 'source-layer': 'waterway', paint: { 'line-color': c.agua, 'line-width': segunZoom(11, 1, 17, 5) } },
      { id: 'edificio', type: 'fill', source: 'calles', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.edificio } },
      calles('camino', ['path', 'track'], c.calle, segunZoom(14, 0.5, 18, 3), 14),
      calles('calle', ['minor', 'service'], c.calle, segunZoom(12, 0.5, 15, 3, 18, 14), 12),
      calles('principal', ['primary', 'secondary', 'tertiary', 'trunk', 'motorway'], c.principal, segunZoom(10, 1, 14, 3.5, 18, 20)),
      { ...calles('tren', ['rail'], c.tren, segunZoom(11, 1, 17, 3)), layout: {} } as LayerSpecification,
      {
        id: 'recorrido-borde', // hay líneas de color muy claro, que sobre el papel no se verían
        type: 'line',
        source: 'recorridos',
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility: unaLinea ? 'visible' : 'none' },
        paint: { 'line-color': c.tinta, 'line-width': segunZoom(10, 4, 14, 8, 18, 14) },
      },
      {
        id: 'recorrido',
        type: 'line',
        source: 'recorridos',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        // Todas a la vez van muy transparentes, para que no tapen las calles ni los buses.
        paint: { 'line-color': ['get', 'color'], 'line-opacity': unaLinea ? 1 : 0.28, 'line-width': unaLinea ? segunZoom(10, 2.5, 14, 5, 18, 10) : segunZoom(10, 1.5, 14, 4, 18, 9) },
      },
      {
        id: 'nombre-calle',
        type: 'symbol',
        source: 'calles',
        'source-layer': 'transportation_name',
        minzoom: 14,
        layout: { 'symbol-placement': 'line', 'text-field': nombre, 'text-font': ['Noto Sans Regular'], 'text-size': 14 },
        paint: letra,
      },
      {
        id: 'nombre-lugar',
        type: 'symbol',
        source: 'calles',
        'source-layer': 'place',
        maxzoom: 16,
        layout: { 'text-field': nombre, 'text-font': ['Noto Sans Regular'], 'text-size': 15, 'text-max-width': 8 },
        paint: { ...letra, 'text-color': c.tinta },
      },
      {
        id: 'nombre-sitio',
        type: 'symbol',
        source: 'nombres-sitios',
        minzoom: 14.5,
        layout: { 'text-field': ['get', 'nombre'], 'text-font': ['Noto Sans Regular'], 'text-size': 14, 'text-max-width': 8, 'text-anchor': 'top', 'text-offset': [0, 1.75] },
        paint: { ...letra, 'text-color': c.sitio },
      },
      {
        id: 'sitios',
        type: 'symbol',
        source: 'sitios',
        filter: ['any', ['get', 'principal'], ['>=', ['zoom'], 13]], // de lejos, solo los principales
        layout: { 'icon-image': ['get', 'imagen'], 'icon-size': segunZoom(10, 0.55, 13, 0.75, 16, 1), 'icon-allow-overlap': true },
      },
      {
        id: 'paradas',
        type: 'circle',
        source: 'paradas',
        paint: { 'circle-color': c.tinta, 'circle-stroke-color': c.papel, 'circle-radius': segunZoom(11, 2, 14, 5, 17, 10), 'circle-stroke-width': segunZoom(11, 0.5, 14, 1.5, 17, 2.5) },
      },
      {
        id: 'favoritas',
        type: 'symbol',
        source: 'favoritas',
        layout: { 'icon-image': ['get', 'imagen'], 'icon-size': segunZoom(10, 0.6, 14, 0.9, 16, 1), 'icon-allow-overlap': true },
      },
      { id: 'yo', type: 'circle', source: 'yo', paint: { 'circle-color': '#0194DA', 'circle-radius': 9, 'circle-stroke-color': c.papel, 'circle-stroke-width': 4 } },
      {
        id: 'elegida',
        type: 'circle',
        source: 'paradas',
        filter: ['==', ['get', 'id'], elegida ?? ''],
        // Si tiene icono, solo se le pone un anillo alrededor.
        paint: iconos[elegida ?? '']
          ? { 'circle-color': 'transparent', 'circle-radius': 19, 'circle-stroke-color': c.tinta, 'circle-stroke-width': 4 }
          : { 'circle-color': c.papel, 'circle-radius': 11, 'circle-stroke-color': c.tinta, 'circle-stroke-width': 6 },
      },
    ],
  };
}

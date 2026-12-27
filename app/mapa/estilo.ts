import type { Feature } from 'geojson';
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { MAPA } from '../../config.ts';
import type { Parada } from '../../core/tipos.ts';
import type { Idioma } from '../estado/ajustes.ts';

const CLARO = { papel: '#FFFFFF', tinta: '#17101A', suave: '#5C5560', agua: '#CFDDE4', verde: '#E6EEE2', edificio: '#EFEDF0', calle: '#DAD6DC', principal: '#C3BDC6', tren: '#A9A2AD' };
const OSCURO: typeof CLARO = { papel: '#121014', tinta: '#F6F2F4', suave: '#B5AEB4', agua: '#1D2B33', verde: '#18211A', edificio: '#1E1B21', calle: '#322E36', principal: '#47414C', tren: '#5A5360' };

export interface DatosMapa {
  paradas: readonly Parada[];
  elegida: string | null;
  yo: { lat: number; lon: number } | null;
}

const punto = (lat: number, lon: number, id = ''): Feature => ({ type: 'Feature', properties: { id }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const conjunto = (features: Feature[]) => ({ type: 'geojson' as const, data: { type: 'FeatureCollection' as const, features } });
/** Un valor que crece con el zoom: [zoom, valor, zoom, valor...]. */
const segunZoom = (...pasos: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...pasos] as unknown as ExpressionSpecification;
const deClase = (...clases: string[]): ExpressionSpecification => ['in', ['get', 'class'], ['literal', clases]];

/**
 * El dibujo del mapa. Las calles vienen de OpenFreeMap (esquema de OpenMapTiles); las paradas, del horario guardado.
 * Por eso, sin conexión, faltan las calles pero no las paradas.
 */
export function estiloMapa(oscuro: boolean, lengua: Idioma, { paradas, elegida, yo }: DatosMapa): StyleSpecification {
  const c = oscuro ? OSCURO : CLARO;
  const nombre: ExpressionSpecification = ['coalesce', ['get', `name:${lengua}`], ['get', 'name']];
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
        id: 'paradas',
        type: 'circle',
        source: 'paradas',
        paint: { 'circle-color': c.tinta, 'circle-stroke-color': c.papel, 'circle-radius': segunZoom(11, 2, 14, 5, 17, 10), 'circle-stroke-width': segunZoom(11, 0.5, 14, 1.5, 17, 2.5) },
      },
      { id: 'yo', type: 'circle', source: 'yo', paint: { 'circle-color': '#0194DA', 'circle-radius': 9, 'circle-stroke-color': c.papel, 'circle-stroke-width': 4 } },
      {
        id: 'elegida',
        type: 'circle',
        source: 'paradas',
        filter: ['==', ['get', 'id'], elegida ?? ''],
        paint: { 'circle-color': c.papel, 'circle-radius': 11, 'circle-stroke-color': c.tinta, 'circle-stroke-width': 6 },
      },
    ],
  };
}

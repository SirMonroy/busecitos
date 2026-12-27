// Lo único que usa MapLibre. Pesa bastante, así que se carga aparte, la primera vez que se abre el mapa.
import { AttributionControl, Map as Mapa, setWorkerUrl, type LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import trabajador from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAPA } from '../../config.ts';
import type { Parada } from '../../core/tipos.ts';
import { estiloMapa, type DatosMapa } from './estilo.ts';

setWorkerUrl(trabajador); // un hilo aparte que prepara las calles, para que el mapa no dé tirones

const DEDO = 24; // px alrededor del toque en los que se busca una parada
const TARJETA = 190; // px de abajo que tapa la tarjeta de la parada elegida

// Se recuerda mientras la app esté abierta, para volver al mismo sitio al cambiar de pestaña.
let vista: { center: [number, number]; zoom: number } = { center: [-8.5449, 42.8782], zoom: 13.5 };

export interface Lienzo {
  pintar(oscuro: boolean, datos: DatosMapa): void;
  zoom(cuanto: 1 | -1): void;
  irA(lat: number, lon: number): void;
  /** Mueve el mapa solo si la tarjeta taparía el punto. */
  destapar(lat: number, lon: number): void;
  reintentar(): void;
  quitar(): void;
}

interface Opciones {
  limites: LngLatBoundsLike;
  textos: { mapa: string; atribucion: string };
  alTocar: (stopId: string | null) => void;
  alCambiarCalles: (hay: boolean) => void;
}

/** Lanza un error si el navegador no puede dibujar el mapa (sin WebGL). */
export function crearLienzo(contenedor: HTMLElement, oscuro: boolean, datos: DatosMapa, { limites, textos, alTocar, alCambiarCalles }: Opciones): Lienzo {
  let paradas: readonly Parada[] = datos.paradas;
  const mapa = new Mapa({
    container: contenedor,
    style: estiloMapa(oscuro, datos),
    ...vista,
    minZoom: 10,
    maxZoom: 18,
    maxBounds: limites,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: false,
    locale: { 'Map.Title': textos.mapa, 'AttributionControl.ToggleAttribution': textos.atribucion },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.keyboard.disableRotation();
  mapa.addControl(new AttributionControl({ compact: true }), 'top-left');

  mapa.on('moveend', () => {
    const { lng, lat } = mapa.getCenter();
    vista = { center: [lng, lat], zoom: mapa.getZoom() };
  });
  mapa.on('click', ({ point }) => {
    let cerca: { id: string; px: number } | null = null;
    for (const [id, , lat, lon] of paradas) {
      const p = mapa.project([lon, lat]);
      const px = Math.hypot(p.x - point.x, p.y - point.y);
      if (px <= (cerca?.px ?? DEDO)) cerca = { id, px };
    }
    alTocar(cerca?.id ?? null);
  });
  mapa.on('error', (e) => {
    if ((e as { sourceId?: string }).sourceId === 'calles') alCambiarCalles(false);
    else console.warn('mapa:', e.error?.message);
  });
  mapa.on('sourcedata', (e) => {
    if (e.sourceId === 'calles' && e.tile?.state === 'loaded') alCambiarCalles(true);
  });

  return {
    pintar(modo, d) {
      paradas = d.paradas;
      mapa.setStyle(estiloMapa(modo, d)); // MapLibre solo cambia lo que sea distinto
    },
    zoom: (cuanto) => void (cuanto > 0 ? mapa.zoomIn() : mapa.zoomOut()),
    irA: (lat, lon) => void mapa.flyTo({ center: [lon, lat], zoom: Math.max(mapa.getZoom(), 16) }),
    destapar(lat, lon) {
      const sobra = mapa.project([lon, lat]).y - (contenedor.clientHeight - TARJETA);
      if (sobra > 0) mapa.panBy([0, sobra + 40]);
    },
    reintentar: () => void mapa.getSource<import('maplibre-gl').VectorTileSource>('calles')?.setUrl(MAPA.calles),
    quitar: () => mapa.remove(),
  };
}

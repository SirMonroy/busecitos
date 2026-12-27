// Lo único que usa MapLibre. Pesa bastante, así que se carga aparte, la primera vez que se abre el mapa.
import { AttributionControl, Map as Mapa, Marker, setWorkerUrl, type LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import trabajador from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MAPA } from '../../config.ts';
import type { Parada } from '../../core/tipos.ts';
import { anima, quieto, suave } from '../dibujo/anima.ts';
import { estiloMapa, type DatosMapa } from './estilo.ts';
import { dibujarIcono, ESCALA_IMAGENES } from './imagenes.ts';

setWorkerUrl(trabajador); // un hilo aparte que prepara las calles, para que el mapa no dé tirones

const DEDO = 24; // px alrededor del toque en los que se busca una parada
const ENCIMA = 12; // px: tan cerca de una parada, se ha tocado la parada y no el sitio que tenga al lado
const TARJETA = 190; // px de abajo que tapa la tarjeta de la parada elegida

// Se recuerda mientras la app esté abierta, para volver al mismo sitio al cambiar de pestaña.
let vista: { center: [number, number]; zoom: number } = { center: [-8.5449, 42.8782], zoom: 13.5 };

/** Un bus sobre el mapa. "leer" es lo que oye quien usa lector de pantalla. */
export interface Ficha {
  id: string;
  texto: string;
  leer: string;
  lat: number;
  lon: number;
  rumbo: number | null;
  fondo: string;
  letra: string;
  viejo: boolean;
  elegido: boolean;
}

export interface Lienzo {
  ponerBuses(fichas: Ficha[]): void;
  /** Enseña entera una zona: las paradas de una línea. */
  encuadrar(puntos: { lat: number; lon: number }[]): void;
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
  /** Un sitio conocido, por su nombre en castellano. */
  alTocarSitio: (es: string) => void;
  alTocarBus: (id: string) => void;
  alCambiarCalles: (hay: boolean) => void;
}

/** Lanza un error si el navegador no puede dibujar el mapa (sin WebGL). */
export function crearLienzo(contenedor: HTMLElement, oscuro: boolean, datos: DatosMapa, { limites, textos, alTocar, alTocarSitio, alTocarBus, alCambiarCalles }: Opciones): Lienzo {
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
  // Los iconos se dibujan aquí la primera vez que el mapa pide cada uno.
  mapa.setMissingStyleImageResolver(async (id) => {
    const imagen = dibujarIcono(id);
    if (imagen && !mapa.hasImage(id)) mapa.addImage(id, imagen, { pixelRatio: ESCALA_IMAGENES });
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
    const sitio = cerca && cerca.px <= ENCIMA ? undefined : mapa.queryRenderedFeatures(point, { layers: ['sitios', 'nombre-sitio'] })[0];
    if (sitio) alTocarSitio(String(sitio.properties.id));
    else alTocar(cerca?.id ?? null);
  });
  mapa.on('error', (e) => {
    if ((e as { sourceId?: string }).sourceId === 'calles') alCambiarCalles(false);
    else console.warn('mapa:', e.error?.message);
  });
  mapa.on('sourcedata', (e) => {
    if (e.sourceId === 'calles' && e.tile?.state === 'loaded') alCambiarCalles(true);
  });

  const buses = new Map<string, { marca: Marker; boton: HTMLButtonElement; parar: () => void }>();
  const crearBus = (id: string, lat: number, lon: number) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'mapa-bus';
    const placa = boton.appendChild(document.createElement('span'));
    placa.className = 'mapa-bus-placa';
    boton.addEventListener('click', (e) => {
      e.stopPropagation(); // que el mapa no busque además una parada debajo
      alTocarBus(id);
    });
    const bus = { marca: new Marker({ element: boton }).setLngLat([lon, lat]).addTo(mapa), boton, parar: () => {} };
    buses.set(id, bus);
    return bus;
  };

  return {
    ponerBuses(fichas) {
      const quedan = new Set(fichas.map((f) => f.id));
      for (const [id, bus] of buses) {
        if (quedan.has(id)) continue;
        bus.parar();
        bus.marca.remove();
        buses.delete(id);
      }
      for (const f of fichas) {
        const bus = buses.get(f.id) ?? crearBus(f.id, f.lat, f.lon);
        const { boton, marca } = bus;
        boton.firstElementChild!.textContent = f.texto;
        boton.setAttribute('aria-label', f.leer);
        boton.setAttribute('aria-pressed', String(f.elegido));
        boton.classList.toggle('mapa-bus-viejo', f.viejo);
        boton.classList.toggle('mapa-bus-sin-rumbo', f.rumbo === null);
        boton.style.setProperty('--fondo', f.fondo);
        boton.style.setProperty('--letra', f.letra);
        boton.style.setProperty('--rumbo', `${f.rumbo ?? 0}deg`);
        const de = marca.getLngLat();
        if (de.lat === f.lat && de.lng === f.lon) continue;
        bus.parar();
        if (quieto()) marca.setLngLat([f.lon, f.lat]);
        else bus.parar = anima(900, (p) => marca.setLngLat([de.lng + (f.lon - de.lng) * suave(p), de.lat + (f.lat - de.lat) * suave(p)]));
      }
    },
    encuadrar(puntos) {
      if (!puntos.length) return;
      const lat = puntos.map((p) => p.lat);
      const lon = puntos.map((p) => p.lon);
      mapa.fitBounds([Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)], { padding: { top: 130, bottom: 60, left: 40, right: 70 }, maxZoom: 15 });
    },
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
    quitar() {
      for (const bus of buses.values()) bus.parar();
      mapa.remove();
    },
  };
}

// Prepara la app para una prueba: reloj, horario y directo guardados. Nunca llama a los servidores reales.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { MAPA } from '../config.ts';
import type { RespuestaBuses } from '../core/buses.ts';
import { leerLlegadas, type Llegada } from '../core/llegadas.ts';
import { comprimir } from '../core/trazados.ts';
import { convertir, type Overrides } from '../data/convertir.ts';
import { abrirGtfs } from '../data/zip.ts';

const leer = (ruta: string) => readFileSync(new URL(ruta, import.meta.url));
const json = (ruta: string): unknown => JSON.parse(leer(ruta).toString());

/** El mismo horario de siempre, aunque el publicado se actualice cada noche. */
export const { horario } = convertir(abrirGtfs(new Uint8Array(leer('../fixtures/gtfs-2026-12-25.zip'))), json('../data/overrides.json') as Overrides);

/** Trazados de mentira: de parada a parada en línea recta. */
const TRAZADOS = Object.fromEntries(
  horario.lineas.map(({ id }, i) => [
    id,
    horario.trayectos.filter((t) => t.linea === i).map((t) => comprimir(t.paradas.map((p) => [horario.paradas[p]![2], horario.paradas[p]![3]]))),
  ]),
);

export const AHORA = 1798369060; // domingo 27-12-2026, 11:57:40: cuando se guardaron las llegadas
export const SENRA = '000599'; // Senra nº 14
export const CLINICO = '000278'; // Hospital Clínico

export const LLEGADAS: Record<string, Llegada[]> = {
  [SENRA]: leerLlegadas(json('../fixtures/llegadas-000599.json')),
  [CLINICO]: leerLlegadas(json('../fixtures/llegadas-000278.json')),
};

export interface Opciones {
  ahora?: number;
  favoritas?: string[];
  nombres?: Record<string, string>;
  iconos?: Record<string, string>;
  idioma?: 'es' | 'gl';
  /** Qué responde el directo a cada parada. 'caido' = error 502. Se puede cambiar durante la prueba. */
  directo?: (stopId: string) => { edad: number; llegadas: Llegada[] } | 'caido';
  /** Los buses del mapa. 'caido' = error 502. */
  buses?: RespuestaBuses['buses'] | 'caido';
  /** Si se puede bajar por dónde va cada línea. */
  trazados?: boolean;
  /** Si el servidor de las calles del mapa responde. Se puede cambiar durante la prueba. */
  calles?: boolean;
}

export async function abrir(page: Page, ruta = '/', opciones: Opciones = {}): Promise<void> {
  const { ahora = AHORA, favoritas, nombres, iconos, idioma } = opciones;
  opciones.directo ??= (id) => ({ edad: 2, llegadas: LLEGADAS[id] ?? [] });
  await page.clock.install({ time: ahora * 1000 }); // a partir de ahí el reloj avanza solo; se adelanta con page.clock
  await page.route('**/datos/horario.json', (r) => r.fulfill({ json: horario }));
  await page.route('**/datos/trazados.json', (r) => (opciones.trazados === false ? r.abort() : r.fulfill({ json: TRAZADOS })));
  await page.route('**/api/llegadas/*', (r) => {
    const dato = opciones.directo!(new URL(r.request().url()).pathname.split('/').pop()!);
    return dato === 'caido' ? r.fulfill({ status: 502, json: { error: 'sin_directo' } }) : r.fulfill({ json: dato });
  });
  await page.route('**/api/buses', (r) => (opciones.buses === 'caido' ? r.fulfill({ status: 502, json: { error: 'sin_directo' } }) : r.fulfill({ json: { buses: opciones.buses ?? [] } })));
  // Calles de mentira: el servidor responde, pero todas las teselas están vacías.
  await page.route(`${MAPA.servidor}/**`, (r) => {
    if (opciones.calles === false) return r.abort();
    return r.request().url() === MAPA.calles
      ? r.fulfill({ json: { tilejson: '3.0.0', tiles: [`${MAPA.servidor}/{z}/{x}/{y}.pbf`], maxzoom: 14, attribution: '© OpenStreetMap' }, headers: { 'access-control-allow-origin': '*' } })
      : r.fulfill({ status: 200, body: '', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.addInitScript(
    (guardado) => {
      for (const [clave, valor] of Object.entries(guardado)) if (valor && !localStorage.getItem(clave)) localStorage.setItem(clave, JSON.stringify(valor));
    },
    { 'busecitos.favoritas': favoritas, 'busecitos.nombres': nombres, 'busecitos.iconos': iconos, 'busecitos.idioma': idioma },
  );
  await page.goto(ruta);
}

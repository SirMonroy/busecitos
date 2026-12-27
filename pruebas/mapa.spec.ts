import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { MAPA } from '../config.ts';
import { abrir, SENRA, type Opciones } from './preparar.ts';

const JUNTO_A_SENRA = { latitude: 42.8768, longitude: -8.54497 };
const SIN_CALLES = 'No se han podido cargar las calles.';

const lienzo = (page: Page) => page.getByRole('region', { name: 'Mapa de paradas' });
const donde = (page: Page) => page.getByRole('button', { name: 'Dónde estoy' });
const tarjeta = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('link');

/** Centra el mapa en Senra nº 14 con "Dónde estoy" y toca el centro. */
async function tocarSenra(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // el mapa salta al sitio en vez de volar: el toque no lo interrumpe
  await donde(page).click();
  await expect(async () => {
    const caja = (await lienzo(page).boundingBox())!;
    await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await expect(tarjeta(page)).toContainText('Senra nº 14', { timeout: 500 });
  }).toPass();
}

test.describe('junto a Senra', () => {
  test.use({ permissions: ['geolocation'], geolocation: JUNTO_A_SENRA });

  test('al tocar una parada salen sus buses, se abre y al volver sigue el mapa', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await abrir(page);
    await page.getByRole('link', { name: 'Mapa' }).click();
    await tocarSenra(page);
    await expect(tarjeta(page)).toContainText('Línea 10, Puerto de Conxo, 5 minutos, en directo');
    await tarjeta(page).click();
    await expect(page).toHaveURL(`/#/parada/${SENRA}`);
    await expect(page.getByRole('heading', { name: 'Senra nº 14' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mapa' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page).toHaveURL('/#/mapa');
    await expect(tarjeta(page)).toContainText('Senra nº 14');
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(tarjeta(page)).toHaveCount(0);
    expect(errores).toEqual([]);
  });

  test('sin las calles lo dice, las paradas siguen, y "Reintentar" las carga', async ({ page }) => {
    const opciones: Opciones = { calles: false };
    await abrir(page, '/#/mapa', opciones);
    await expect(page.getByText(SIN_CALLES)).toBeVisible();
    await tocarSenra(page);
    await page.getByRole('button', { name: 'Cerrar' }).click();
    opciones.calles = true;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText(SIN_CALLES)).toHaveCount(0);
  });

  test('funciona con las cabeceras de seguridad que se publican', async ({ page }) => {
    const politica = /Content-Security-Policy: (.*)/.exec(readFileSync(new URL('../app/public/_headers', import.meta.url), 'utf8'))![1]!;
    expect(politica).toContain(MAPA.servidor);
    const bloqueos: string[] = [];
    page.on('console', (m) => m.text().includes('Content Security Policy') && bloqueos.push(m.text()));
    let calles = 0;
    page.on('request', (r) => r.url().endsWith('.pbf') && calles++);
    await page.route('http://localhost:*/', async (r) => {
      const respuesta = await r.fetch();
      await r.fulfill({ response: respuesta, headers: { ...respuesta.headers(), 'content-security-policy': politica } });
    });
    await abrir(page, '/#/mapa');
    await tocarSenra(page);
    await expect.poll(() => calles).toBeGreaterThan(0);
    expect(bloqueos).toEqual([]);
  });
});

test('la ubicación solo se pide al pulsar, y sin permiso el mapa sigue', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, mal) => mal?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
  });
  await abrir(page, '/#/mapa');
  await expect(donde(page)).toBeVisible();
  await expect(page.getByText('Sin permiso de ubicación.')).toHaveCount(0);
  await donde(page).click();
  await expect(page.getByText('Sin permiso de ubicación.')).toBeVisible();
  await expect(lienzo(page)).toBeVisible();
});

test.describe('fuera de Santiago', () => {
  test.use({ permissions: ['geolocation'], geolocation: { latitude: 42.24, longitude: -8.72 } });
  test('dice que estás fuera de la zona', async ({ page }) => {
    await abrir(page, '/#/mapa');
    await donde(page).click();
    await expect(page.getByText('Estás fuera de la zona del mapa.')).toBeVisible();
  });
});

test('sin WebGL lo dice, y el resto de la app funciona', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await abrir(page, '/#/mapa');
  await expect(page.getByText('No se ha podido abrir el mapa en este dispositivo.')).toBeVisible();
  await page.getByRole('link', { name: 'Paradas' }).click();
  await expect(page.getByRole('searchbox', { name: 'Buscar parada' })).toBeVisible();
});

test('en gallego y a 320 px nada se sale de la pantalla', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, '/#/mapa', { idioma: 'gl', calles: false });
  await expect(page.getByText('Non se puideron cargar as rúas.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

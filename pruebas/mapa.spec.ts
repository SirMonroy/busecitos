import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { MAPA } from '../config.ts';
import { abrir, SENRA, type Opciones } from './preparar.ts';

const JUNTO_A_SENRA = { latitude: 42.8768, longitude: -8.54497 };
const SIN_CALLES = 'No se han podido cargar las calles.';

const lienzo = (page: Page) => page.getByRole('region', { name: 'Mapa de paradas y buses' });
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

const BUSES = [
  { id: 'bus-1', viaje: '000003_030012_1652', linea: '000003', lat: 42.8745, lon: -8.5475, rumbo: 130, edad: 5 },
  { id: 'bus-3', viaje: '000010_100002_1303', linea: '000010', lat: 42.882, lon: -8.541, rumbo: null, edad: 90 },
  { id: 'bus-9', viaje: '000001_x_1', linea: '000001', lat: 42.88, lon: -8.55, rumbo: 10, edad: 400 },
];

test('los buses salen en directo, los viejos se atenúan y los caducados no salen', async ({ page }) => {
  const opciones: Opciones = { buses: BUSES };
  await abrir(page, '/#/mapa', opciones);
  const bus = (linea: string) => page.locator('.mapa-lienzo').getByRole('button', { name: new RegExp(`^Línea ${linea}\\b`) });
  await expect(bus('3')).toHaveCSS('opacity', '1');
  await expect(bus('10')).toHaveCSS('opacity', '0.45');
  await expect(bus('1')).toHaveCount(0);
  await bus('3').click();
  await expect(page.getByText('En directo. Posición estimada, de hace')).toBeVisible();

  await page.getByRole('button', { name: 'Ver solo la línea 3' }).click();
  await expect(bus('10')).toHaveCount(0);
  const filtro = page.getByRole('list', { name: 'Ver solo una línea' }).getByRole('button', { name: 'Línea 3', exact: true });
  await expect(filtro).toHaveAttribute('aria-pressed', 'true');
  await expect(filtro).toBeInViewport({ ratio: 1 });
  await filtro.click();
  await expect(bus('10')).toHaveCount(1);

  opciones.buses = 'caido';
  await page.clock.fastForward(200_000);
  await expect(bus('3')).toHaveCount(0);
  await expect(page.getByText('Ahora no se puede ver dónde están los buses.')).toBeVisible();
});

/** Los píxeles del centro del mapa, donde queda lo que haya junto a la ubicación. */
const centro = async (page: Page) => {
  const caja = (await lienzo(page).boundingBox())!;
  return (await page.screenshot({ clip: { x: caja.x + caja.width / 2 - 25, y: caja.y + caja.height / 2 - 25, width: 50, height: 50 } })).toString('base64');
};

test.describe('junto a la catedral', () => {
  test.use({ permissions: ['geolocation'], geolocation: { latitude: 42.8804, longitude: -8.54463 } });

  for (const calles of [true, false]) {
    test(`al tocar un sitio conocido sale su nombre y se puede ir a él (${calles ? 'con' : 'sin'} calles)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrir(page, '/#/mapa', { calles });
      await donde(page).click();
      await expect(async () => {
        const caja = (await lienzo(page).boundingBox())!;
        await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
        await expect(page.getByRole('heading', { name: 'Catedral de Santiago' })).toBeVisible({ timeout: 500 });
      }).toPass();
      await page.getByRole('button', { name: 'Cómo llegar' }).click();
      await expect(page).toHaveURL('/#/ir');
      await expect(page.getByRole('button', { name: /^Hasta/ })).toContainText('Catedral de Santiago');
    });
  }
});

test.describe('junto a una favorita', () => {
  test.use({ permissions: ['geolocation'], geolocation: JUNTO_A_SENRA });

  test('la favorita con icono se distingue en el mapa y se toca igual', async ({ page, context }) => {
    const otra = await context.newPage();
    const ver = async (p: Page, iconos?: Record<string, string>) => {
      await abrir(p, '/#/mapa', { favoritas: [SENRA], iconos });
      await tocarSenra(p);
      await p.getByRole('button', { name: 'Cerrar' }).click();
      await p.waitForTimeout(500); // que acabe de dibujarse
      return centro(p);
    };
    const con = await ver(page, { [SENRA]: 'casa' });
    await page.evaluate(() => localStorage.clear());
    expect(await ver(otra)).not.toBe(con);
  });
});

/** Cuántos píxeles del mapa, por debajo de los botones de las líneas, son exactamente de un color. */
const pixeles = async (page: Page, color: [number, number, number]) => {
  const foto = (await page.screenshot({ clip: { x: 0, y: 120, width: 390, height: 600 } })).toString('base64');
  return page.evaluate(
    async ([png, rgb]) => {
      const imagen = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const p = new OffscreenCanvas(imagen.width, imagen.height).getContext('2d')!;
      p.drawImage(imagen, 0, 0);
      const { data } = p.getImageData(0, 0, imagen.width, imagen.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (rgb.every((v, k) => data[i + k] === v)) n++;
      return n;
    },
    [foto, color] as const,
  );
};

test('al elegir una línea se dibuja su recorrido con su color', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, '/#/mapa');
  const suColor: [number, number, number] = [0x01, 0xa0, 0x9a];
  const boton = page.getByRole('list', { name: 'Ver solo una línea' }).getByRole('button', { name: 'Línea 3', exact: true });
  await expect(boton).toBeVisible();
  expect(await pixeles(page, suColor)).toBeLessThan(20); // con todas a la vez va transparente
  await boton.click();
  await expect.poll(() => pixeles(page, suColor)).toBeGreaterThan(300);
});

test('si no se puede bajar el recorrido de las líneas, el mapa sigue', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await abrir(page, '/#/mapa', { trazados: false, buses: BUSES });
  await expect(page.locator('.mapa-lienzo').getByRole('button', { name: /^Línea 3\b/ })).toBeVisible();
  expect(errores).toEqual([]);
});

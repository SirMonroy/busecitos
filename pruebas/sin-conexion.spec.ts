import { expect, test, type Page } from '@playwright/test';
import { abrir, horario, SENRA } from './preparar.ts';

test.use({ serviceWorkers: 'allow' });

const HORARIO = '**/datos/horario.json';
const fecha = (page: Page, dia: number) => page.getByText(`Horario con fecha del ${dia} de diciembre de 2026`);
/** Espera a que el horario esté guardado en el móvil. */
const guardado = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((bien) => {
            const abrir = indexedDB.open('busecitos', 1);
            abrir.onupgradeneeded = () => abrir.transaction!.abort(); // aún no existe: que la cree la app
            abrir.onerror = () => bien(null);
            abrir.onsuccess = () => {
              const p = abrir.result.transaction('horario').objectStore('horario').get('actual');
              p.onsuccess = () => {
                abrir.result.close();
                bien(p.result ? (JSON.parse(p.result as string) as { version: string }).version : null);
              };
            };
          }),
      ),
    )
    .not.toBeNull();
const conServiceWorker = (page: Page) => expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
/** Hace creer a la página que se ha escondido o que ha vuelto. */
const visible = (page: Page, si: boolean) =>
  page.evaluate((v) => {
    Object.defineProperty(document, 'hidden', { value: !v, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, si);

test('se abre sin conexión después de la primera visita y enseña horarios', async ({ page, context }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await conServiceWorker(page);
  await guardado(page);
  for (const ruta of [HORARIO, '**/api/**']) await page.route(ruta, (r) => r.abort());
  await context.setOffline(true);
  expect(await page.evaluate(() => fetch('/datos/meta.json').then(() => 'hay red', () => 'sin red'))).toBe('sin red');
  await page.reload();
  await expect(page.getByText(`Parada ${SENRA}`)).toBeVisible();
  await expect(page.getByText('Puerto de Conxo').first()).toBeVisible();
  await expect(page.locator('.parada').getByText('En directo')).toHaveCount(0);
});

test('de principio a fin: buscar, abrir, favorita, volver y recargar sin conexión', async ({ page, context }) => {
  await abrir(page);
  await page.getByRole('searchbox', { name: 'Buscar parada' }).fill('senra 14');
  await page.getByRole('link', { name: /^Senra nº 14/ }).click();
  await expect(page.getByRole('heading', { name: 'Senra nº 14' })).toBeVisible();
  await page.getByRole('button', { name: 'Favorita' }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.locator('.parada')).toHaveCount(0);
  await page.getByRole('link', { name: 'Favoritas' }).click();
  const favorita = page.getByRole('main').getByRole('listitem').getByRole('link');
  await expect(favorita).toHaveAccessibleName('Senra nº 14: Línea 10, Puerto de Conxo, 5 minutos, en directo');
  await conServiceWorker(page);
  await guardado(page);
  for (const ruta of [HORARIO, '**/api/**']) await page.route(ruta, (r) => r.abort());
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Sin conexión. Horario guardado del 25 de diciembre de 2026.')).toBeVisible();
  await expect(favorita).toHaveAccessibleName(/^Senra nº 14: Línea .*, previsto$/);
});

test('el horario nuevo sustituye al viejo sin recargar, a la vuelta y pasadas 6 h', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(fecha(page, 25)).toBeVisible();
  await guardado(page);
  let consultas = 0;
  await page.route(HORARIO, (r) => {
    consultas++;
    return r.fulfill({ json: { ...horario, version: '2026-12-28' } });
  });
  await page.evaluate(() => void (document.title = 'sin recargar'));
  await visible(page, false);
  await visible(page, true);
  expect(consultas).toBe(0);
  await page.clock.fastForward('06:00:01');
  await visible(page, true);
  await expect(fecha(page, 28)).toBeVisible();
  await expect(page).toHaveTitle('sin recargar');
});

test('al abrir se ve el guardado aunque el servidor tarde, y luego el nuevo', async ({ page }) => {
  await abrir(page, '/#/mas');
  await guardado(page);
  let contestar = () => {};
  const espera = new Promise<void>((f) => (contestar = f));
  await page.route(HORARIO, async (r) => {
    await espera;
    await r.fulfill({ json: { ...horario, version: '2026-12-28' } });
  });
  await page.reload();
  await expect(fecha(page, 25)).toBeVisible();
  contestar();
  await expect(fecha(page, 28)).toBeVisible();
});

for (const [caso, cuerpo] of [
  ['cortado', JSON.stringify(horario).slice(0, 5000)],
  ['sin viajes', JSON.stringify({ ...horario, version: '2026-12-28', viajes: [] })],
  ['de otro formato', JSON.stringify({ ...horario, version: '2026-12-28', formato: 2 })],
] as const) {
  test(`un horario ${caso} no sustituye al bueno`, async ({ page }) => {
    await abrir(page, '/#/mas');
    await guardado(page);
    await page.route(HORARIO, (r) => r.fulfill({ body: cuerpo, contentType: 'application/json' }));
    for (let i = 0; i < 2; i++) {
      const respuesta = page.waitForResponse(HORARIO);
      await page.reload();
      await (await respuesta).finished();
      await expect(fecha(page, 25)).toBeVisible();
    }
  });
}

test('sin IndexedDB funciona igual, sin guardar', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get: () => { throw new Error('bloqueado'); } }));
  await abrir(page, '/#/mas');
  await expect(fecha(page, 25)).toBeVisible();
});

test('sin horario guardado ni conexión lo dice, y "Reintentar" lo carga', async ({ page }) => {
  let hay = false;
  await abrir(page, '/#/mas');
  await guardado(page);
  await page.evaluate(() => new Promise((f) => (indexedDB.deleteDatabase('busecitos').onsuccess = f)));
  await page.route(HORARIO, (r) => (hay ? r.fallback() : r.abort()));
  await page.reload();
  await expect(page.getByText('No se ha podido cargar el horario.')).toBeVisible();
  hay = true;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(fecha(page, 25)).toBeVisible();
});

test.describe('versión nueva de la app', () => {
  test.beforeEach(async ({ page, context }) => {
    // El mismo sw.js con un comentario distinto: para el navegador ya es otra versión.
    let version = 1;
    await context.route('**/sw.js', async (r) => {
      const respuesta = await r.fetch();
      await r.fulfill({ response: respuesta, body: `${await respuesta.text()}\n// ${version}` });
    });
    await abrir(page, '/#/mas');
    await conServiceWorker(page);
    await expect(page.getByText('Hay una versión nueva')).toHaveCount(0);
    await page.evaluate(() => void (document.title = 'vieja'));
    version = 2;
    await visible(page, true); // al volver a la app busca versiones
    await expect(page.getByText('Hay una versión nueva')).toBeVisible();
    await expect(page).toHaveTitle('vieja'); // mientras se usa no se toca
  });

  test('se aplica con el botón', async ({ page }) => {
    await page.getByRole('button', { name: 'Actualizar ahora' }).click();
    await expect(page).toHaveTitle('Busecitos');
    await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
    await expect(page.getByText('Hay una versión nueva')).toHaveCount(0);
  });

  test('se aplica sola al pasar a segundo plano', async ({ page }) => {
    await visible(page, false);
    await expect(page).toHaveTitle('Busecitos');
    await expect(page.getByText('Hay una versión nueva')).toHaveCount(0);
  });
});

// Las pestañas usadas a la vez: lo que se abre desde una vuelve a ella, y los nombres propios salen en todas.
import { expect, test, type Page } from '@playwright/test';
import { abrir, CLINICO, SENRA } from './preparar.ts';

const pestana = (page: Page, nombre: string) => page.getByRole('navigation').getByRole('link', { name: nombre, exact: true });
const recorrido = (page: Page) => page.getByRole('region', { name: /^Paradas de la línea/ });

/** Con una parada abierta: ve las paradas de su bus, abre otra desde ahí y deshace el camino hasta la primera. */
async function irYVolver(page: Page, actual: string) {
  const primera = page.url();
  await page.getByRole('button', { name: 'Ver todas sus paradas' }).click();
  await expect(recorrido(page)).toBeFocused();
  await expect(pestana(page, actual)).toHaveAttribute('aria-current', 'page');
  await recorrido(page).getByRole('link').last().click();
  await expect(recorrido(page)).toHaveCount(0);
  await expect(pestana(page, actual)).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(recorrido(page)).toBeVisible();
  await page.goBack();
  await expect(recorrido(page)).toHaveCount(0);
  await expect(page).toHaveURL(primera);
  await page.getByRole('button', { name: 'Volver' }).click();
}

for (const idioma of ['es', 'gl'] as const) {
  test(`a 320 px las cinco pestañas caben, se leen enteras y llevan a su sitio (${idioma})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await abrir(page, '/', { idioma });
    const pestanas = page.getByRole('navigation').getByRole('link');
    await expect(pestanas).toHaveCount(5);
    await page.evaluate(() => document.fonts.ready);
    let fin = 0;
    for (const p of await pestanas.all()) {
      await p.click();
      await expect(p).toHaveAttribute('aria-current', 'page');
      const { izquierda, derecha, alto, aire } = await p.evaluate((e: HTMLElement) => {
        const caja = e.getBoundingClientRect();
        const texto = document.createRange();
        texto.selectNodeContents(e);
        const letras = texto.getBoundingClientRect();
        return { izquierda: caja.left, derecha: caja.right, alto: e.offsetHeight, aire: Math.min(letras.left - caja.left, caja.right - letras.right) };
      });
      expect(alto).toBeGreaterThanOrEqual(44);
      expect(derecha - izquierda).toBeGreaterThanOrEqual(43.5);
      expect(aire).toBeGreaterThanOrEqual(5); // entre el texto y el borde
      expect(izquierda).toBeGreaterThanOrEqual(fin - 3); // solo comparten el borde
      fin = derecha;
    }
    expect(fin).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}

test('desde Favoritas: parada, recorrido, otra parada, y vuelta a Favoritas', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA], nombres: { [SENRA]: 'Casa' } });
  await page.getByRole('main').getByRole('listitem').getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Casa' })).toBeVisible();
  await irYVolver(page, 'Favoritas');
  await expect(page).toHaveURL('/#/favoritas');
});

test('desde Ir a: una favorita con su nombre como destino, y al volver sigue el mismo plan', async ({ page }) => {
  await abrir(page, '/#/ir', { favoritas: [SENRA, CLINICO], nombres: { [SENRA]: 'Casa' } });
  await page.getByRole('button', { name: /^Hasta/ }).click();
  await expect(page.getByRole('button', { name: 'Hospital Clínico Parada favorita' })).toBeVisible();
  await page.getByRole('button', { name: 'Casa Senra nº 14' }).click();
  await expect(page.getByRole('button', { name: 'Hasta Casa' })).toBeVisible();
  await page.getByRole('button', { name: /^Desde/ }).click();
  await page.getByRole('button', { name: /^Aeropuerto$/ }).click();
  await expect(page.getByText('Llegas a Casa')).toBeVisible();

  const segunda = page.getByRole('region', { name: 'Cómo llegar' }).getByRole('button', { name: /De \d\d:/ }).nth(1);
  await segunda.click();
  await page.locator('.paso-parada').first().click();
  await expect(page).toHaveURL(/#\/parada\/\w+$/);
  await irYVolver(page, 'Ir a');
  await expect(page).toHaveURL('/#/ir');
  await expect(segunda).toHaveAttribute('aria-expanded', 'true');
});

test.describe('junto a Senra', () => {
  test.use({ permissions: ['geolocation'], geolocation: { latitude: 42.8768, longitude: -8.54497 } });

  test('desde el Mapa: la tarjeta lleva el nombre propio, y al volver sigue abierta', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, '/#/mapa', { favoritas: [SENRA], nombres: { [SENRA]: 'Casa' } });
    await page.getByRole('button', { name: 'Dónde estoy' }).click();
    const mapa = page.getByRole('region', { name: 'Mapa de paradas' });
    const tarjeta = page.getByRole('main').getByRole('listitem').getByRole('link');
    await expect(async () => {
      const caja = (await mapa.boundingBox())!;
      await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
      await expect(tarjeta).toContainText('Casa', { timeout: 500 });
    }).toPass();
    await expect(tarjeta).toContainText('Senra nº 14');
    await tarjeta.click();
    await irYVolver(page, 'Mapa');
    await expect(page).toHaveURL('/#/mapa');
    await expect(tarjeta).toContainText('Casa');
  });
});

test('las últimas búsquedas de Paradas y los sitios recientes de Ir a no se pisan', async ({ page }) => {
  await abrir(page);
  await page.getByRole('searchbox').fill('senra 14');
  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await pestana(page, 'Ir a').click();
  await page.getByRole('button', { name: /^Hasta/ }).click();
  await page.getByRole('button', { name: /^Aeropuerto$/ }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Hasta/ }).click();
  await expect(page.getByRole('button', { name: 'Aeropuerto Reciente' })).toBeVisible();
  await page.getByRole('button', { name: 'Borrar los recientes' }).click();
  await pestana(page, 'Paradas').click();
  await expect(page.getByRole('region', { name: 'Últimas búsquedas' }).getByRole('link')).toContainText('Senra nº 14');
});

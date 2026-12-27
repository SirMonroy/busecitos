// Lo común a todas las pantallas: menú, carga y fallos.
import { expect, test } from '@playwright/test';
import { abrir } from './preparar.ts';

test('mientras carga el horario se ve el menú y la forma de la pantalla', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  await page.addInitScript(() => indexedDB.deleteDatabase('busecitos'));
  await abrir(page, '/#/mas');
  await page.route('**/datos/horario.json', async (r) => {
    await espera;
    await r.fallback();
  });
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('Cargando el horario…');
  await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5);
  soltar();
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
});

test('cada pestaña empieza por arriba, y tocar la actual sube al principio', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await abrir(page, '/#/mas');
  const menu = page.getByRole('navigation');
  const altura = () => page.evaluate(() => scrollY);
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
  await page.evaluate(() => scrollTo(0, 300));
  expect(await altura()).toBe(300);
  await menu.getByRole('link', { name: 'Más' }).click();
  await expect.poll(altura).toBe(0);
  await page.evaluate(() => scrollTo(0, 300));
  await menu.getByRole('link', { name: 'Favoritas' }).click();
  await menu.getByRole('link', { name: 'Más' }).click();
  expect(await altura()).toBe(0);
});

test('si una pantalla se rompe queda un aviso y el menú, y se puede seguir', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
  // Una pantalla que falla al dibujarse: el formato de fechas de "Más" lanza un error.
  await page.evaluate(() => {
    Date.prototype.toLocaleDateString = () => {
      throw new Error('rota a propósito');
    };
  });
  await page.getByText('Galego').click();
  await expect(page.getByRole('alert')).toContainText('Algo fallou nesta pantalla');
  await page.getByRole('navigation').getByRole('link', { name: 'Paradas' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

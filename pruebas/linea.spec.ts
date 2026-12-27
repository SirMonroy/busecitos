import { expect, test } from '@playwright/test';
import { abrir } from './preparar.ts';

test('de Más al horario de una línea, a una de sus paradas y vuelta', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(page.getByRole('link', { name: /^Línea / })).toHaveCount(20);
  await page.getByRole('link', { name: /^Línea 4:/ }).click();
  await expect(page.getByRole('heading', { name: 'Línea 4' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Hacia Laraño' })).toBeVisible();
  await page.getByText(/^Ver sus \d+ paradas$/).first().click();
  await page.getByRole('main').locator('ol').getByRole('link').nth(1).click();
  await expect(page.getByRole('button', { name: 'Favorita' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).last().click(); // el de la parada, que está encima
  await expect(page.locator('details[open]')).toHaveCount(1); // sigue como estaba
  await expect(page.getByRole('button', { name: 'Volver' })).toHaveCount(1); // la parada ha terminado de cerrarse
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page).toHaveURL('/#/mas');
});

test('una línea que no circula en domingo lo dice, y al elegir el lunes salen sus horas', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, '/#/linea/000012');
  await expect(page.getByText('Esta línea no circula ese día.')).toBeVisible();
  await page.getByLabel('Día').fill('2026-12-28');
  await expect(page.locator('.linea-horas').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('una línea que no existe no rompe nada', async ({ page }) => {
  await abrir(page, '/#/linea/999999');
  await expect(page.getByRole('heading', { name: 'No existe esa línea' })).toBeVisible();
});

test('hoy marca la próxima salida y atenúa las pasadas; otro día, no', async ({ page }) => {
  await abrir(page, '/#/linea/000001'); // domingo, 11:57
  await expect(page.getByText('De 07:30 a 22:30. Cada 30 min.')).toBeVisible();
  const horas = page.locator('.linea-horas').first();
  await expect(horas.locator('.linea-proxima')).toHaveText('Próxima salida: 12:00');
  await expect(horas.locator('.linea-pasada').last()).toHaveText('11:30');
  await page.getByLabel('Día').fill('2027-01-03');
  await expect(page.locator('.linea-proxima, .linea-pasada')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';
import { abrir, SENRA } from './preparar.ts';

test('abre una parada con un enlace directo y vuelve al inicio', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await abrir(page, `/#/parada/${SENRA}`);
  await expect(page.getByText('Puerto de Conxo').first()).toBeVisible();
  await page.getByRole('link', { name: 'Paradas' }).click();
  await expect(page.getByText('Puerto de Conxo')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('sale en gallego', async ({ page }) => {
  await abrir(page, '/#/mas', { idioma: 'gl' });
  await expect(page.getByRole('heading', { name: 'Máis' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'gl');
});

import { expect, test, type Page } from '@playwright/test';
import { abrir } from './preparar.ts';

/** Hasta que se ejecuta el script están los dos idiomas: hay que esperar a que quede uno. */
async function esTitulo(page: Page, titulo: string) {
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText(titulo);
}

test('de Más a la privacidad y vuelta, con el idioma y el tema elegidos', async ({ page }) => {
  await abrir(page, '/#/mas');
  await page.getByText('Oscuro', { exact: true }).click();
  await page.getByRole('link', { name: 'Qué hacemos con tus datos' }).click();
  await esTitulo(page, 'Privacidad');
  await expect(page).toHaveTitle('Privacidad · Busecitos');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(18, 16, 20)');
  await page.getByRole('link', { name: 'Galego' }).click();
  await esTitulo(page, 'Privacidade');
  await page.getByRole('link', { name: 'Volver a Busecitos' }).click();
  await expect(page.getByRole('heading', { name: 'Máis' })).toBeVisible();
});

test('la ayuda dice lo mismo en los dos idiomas y lleva a la privacidad', async ({ page }) => {
  await abrir(page, '/#/mas');
  await page.getByRole('link', { name: 'Dudas frecuentes y contacto' }).click();
  await esTitulo(page, 'Ayuda');
  const titulos = page.getByRole('heading', { level: 2 });
  const n = await titulos.count();
  await page.getByRole('link', { name: 'Galego' }).click();
  await esTitulo(page, 'Axuda');
  await expect(titulos).toHaveCount(n);
  await page.getByRole('link', { name: 'que facemos cos teus datos' }).click();
  await esTitulo(page, 'Privacidade');
});

test('sin JavaScript también se leen, con los dos idiomas', async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto('/privacidad.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Privacidad', 'Privacidade']);
  await contexto.close();
});

test('ampliadas al 200 % no se salen de la pantalla', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 });
  for (const pagina of ['/privacidad.html', '/ayuda.html']) {
    await page.goto(pagina);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(195);
  }
});

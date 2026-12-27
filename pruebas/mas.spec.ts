import { devices, expect, test, type Page } from '@playwright/test';
import { abrir } from './preparar.ts';

const fondo = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const CLARO = 'rgb(255, 255, 255)';
const OSCURO = 'rgb(18, 16, 20)';

test('el idioma se cambia al momento y se conserva al recargar', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(page.getByRole('radio', { name: 'Castellano' })).toBeChecked();
  await page.getByText('Galego').click();
  await expect(page.getByRole('heading', { name: 'Máis' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Máis' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Galego' })).toBeChecked();
});

test('el tema se elige con el teclado y se conserva al recargar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await abrir(page, '/#/mas');
  const tema = page.getByRole('group', { name: 'Tema' });
  await expect(tema.getByRole('radio', { name: 'Automático' })).toBeChecked();
  expect(await fondo(page)).toBe(OSCURO);
  await tema.getByRole('radio', { name: 'Automático' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tema.getByRole('radio', { name: 'Claro' })).toBeChecked();
  expect(await fondo(page)).toBe(CLARO);
  await page.reload();
  await expect(tema.getByRole('radio', { name: 'Claro' })).toBeChecked();
  expect(await fondo(page)).toBe(CLARO);
});

test('la barra del sistema sigue el tema elegido', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await abrir(page, '/#/mas');
  const barra = () => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => matchMedia(m.media).matches)!.content);
  await expect.poll(barra).toBe('#121014');
  await page.getByText('Claro', { exact: true }).click();
  await expect.poll(barra).toBe('#FFFFFF');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByText('Oscuro', { exact: true }).click();
  await expect.poll(barra).toBe('#121014');
});

test('acerca de: fechas del horario, atribución y enlaces', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(page.getByText('Horario con fecha del 25 de diciembre de 2026. Vale del 25 de diciembre de 2026 al 31 de diciembre de 2027.')).toBeVisible();
  await expect(page.getByText('Datos: Concello de Santiago de Compostela, STELA, a través de buses-compostela (CC BY-SA 4.0). App no oficial')).toBeVisible();
  const enlace = (name: string) => page.getByRole('link', { name });
  await expect(enlace('buses-compostela')).toHaveAttribute('href', 'https://github.com/buses-compostela/buses-compostela.github.io');
  await expect(enlace('CC BY-SA 4.0')).toHaveAttribute('href', /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  await expect(enlace('GitHub')).toHaveAttribute('href', 'https://github.com/SirMonroy/busecitos');
  for (const letra of ['Familjen Grotesk', 'Sofia Sans']) {
    const r = await page.request.get((await enlace(letra).getAttribute('href'))!);
    expect(await r.text()).toContain('SIL OPEN FONT LICENSE');
  }
});

test.describe('instalar', () => {
  const titulo = 'Instalar Busecitos';

  test('en iPhone enseña los pasos', async ({ browser }) => {
    const { userAgent, viewport } = devices['iPhone 15']!;
    const contexto = await browser.newContext({ userAgent, viewport, locale: 'es-ES', serviceWorkers: 'block' });
    const page = await contexto.newPage();
    await abrir(page, '/#/mas');
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
    await expect(page.getByRole('main').locator('ol').getByRole('listitem')).toHaveCount(3);
    await expect(page.getByText('«Añadir a pantalla de inicio»')).toBeVisible();
    await expect(page.getByText('Instálala antes de guardar favoritas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Instalar' })).toHaveCount(0);
    await contexto.close();
  });

  test('con botón cuando el navegador lo permite, y desaparece al instalarla', async ({ page }) => {
    await abrir(page, '/#/mas');
    await expect(page.getByText('Abre el menú del navegador')).toBeVisible();
    await page.evaluate(() => {
      const aviso = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => void (document.title = 'preguntado') });
      dispatchEvent(aviso);
    });
    await page.getByRole('button', { name: 'Instalar' }).click();
    await expect(page).toHaveTitle('preguntado');
    await expect(page.getByRole('button', { name: 'Instalar' })).toHaveCount(0); // el permiso solo vale una vez
    await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
    await expect(page.getByRole('heading', { name: titulo })).toHaveCount(0);
  });

  test('no sale si ya está instalada', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await abrir(page, '/#/mas');
    await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
    await expect(page.getByRole('heading', { name: titulo })).toHaveCount(0);
  });
});

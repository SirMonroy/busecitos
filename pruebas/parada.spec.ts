import { expect, test, type Page } from '@playwright/test';
import { abrir, AHORA, LLEGADAS, SENRA, type Opciones } from './preparar.ts';

const detalle = (page: Page) => page.locator('.parada');
const cartel = (page: Page) => detalle(page).locator('.capa:not([aria-hidden])');
const numero = (page: Page) => cartel(page).getByRole('img');
const filas = (page: Page) => detalle(page).getByRole('list', { name: 'Siguientes buses' }).getByRole('button');
const enlace = (page: Page) => page.locator(`a[href="#/parada/${SENRA}"]`).first();
const colorBarra = (page: Page) => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);

test('en directo: minutos, color de la línea y los demás buses debajo', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await expect(page.getByRole('heading', { name: 'Senra nº 14' })).toBeVisible();
  await expect(detalle(page).getByText('Parada 000599')).toBeVisible();
  await expect(cartel(page)).toContainText('Puerto de Conxo');
  await expect(cartel(page)).toContainText('En directo');
  await expect(numero(page)).toHaveAccessibleName('5 minutos, en directo');
  await expect(cartel(page)).toHaveCSS('background-color', 'rgb(125, 75, 39)');
  await expect(filas(page).first()).toHaveAccessibleName('Ver línea 9, Figueiras, 8 minutos, en directo');
  await expect(detalle(page).getByRole('button', { name: /línea 10, .* 5 minutos/ })).toHaveCount(0); // el del cartel no se repite
  await expect.poll(() => colorBarra(page)).toBe('#7D4B27');
});

test('sin bus asignado: hora, "Previsto" y sin color', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`, { directo: () => ({ edad: 2, llegadas: LLEGADAS[SENRA]!.filter((l) => !l.bus) }) });
  await filas(page).filter({ hasText: 'Rocha Vella' }).first().click();
  await expect(numero(page)).toHaveAccessibleName('12:47, previsto');
  await expect(cartel(page)).toContainText('Previsto');
  await expect(cartel(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('directo caído o viejo: horario y "Sin datos en directo"', async ({ page }) => {
  const opciones: Opciones = { directo: () => 'caido' };
  await abrir(page, `/#/parada/${SENRA}`, opciones);
  await expect(cartel(page)).toContainText('Sin datos en directo');
  await expect(numero(page)).toHaveAccessibleName(/^\d\d:\d\d, previsto$/);
  await expect(detalle(page).getByText('En directo', { exact: true })).toHaveCount(0);
  opciones.directo = () => ({ edad: 2, llegadas: LLEGADAS[SENRA]! });
  await page.clock.runFor(16_000);
  await expect(cartel(page)).toContainText('En directo');
  opciones.directo = () => ({ edad: 300, llegadas: LLEGADAS[SENRA]! });
  await page.clock.runFor(16_000);
  await expect(cartel(page)).toContainText('Sin datos en directo');
});

test('sin conexión: lo dice y enseña la fecha del horario guardado', async ({ page, context }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA], directo: () => 'caido' });
  await expect(enlace(page)).toBeVisible();
  await context.setOffline(true);
  await enlace(page).click();
  await expect(cartel(page)).toContainText('Sin conexión');
  await expect(numero(page)).toHaveAccessibleName(/previsto$/);
  await expect(detalle(page).getByText('Horario guardado del 25 de diciembre de 2026.')).toBeVisible();
});

test('al tocar un bus pasa al cartel y se queda hasta que se va', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await filas(page).filter({ hasText: 'Figueiras' }).first().click();
  await expect(cartel(page)).toContainText('Figueiras');
  await expect(detalle(page).locator('.capa')).toHaveCount(1); // la ola termina y no deja capas debajo
  await expect(filas(page).first()).toContainText('Puerto de Conxo');
  await page.clock.runFor(60_000);
  await expect(numero(page)).toHaveAccessibleName('7 minutos, en directo');
  await expect(cartel(page)).toContainText('Figueiras');
  await page.clock.fastForward(9 * 60_000);
  await expect(cartel(page)).toContainText('A Rocha');
});

test('elegir otro bus a media ola no deja nada a medias', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  for (const destino of ['Figueiras', 'A Rocha', 'Vidán', 'Puerto de Conxo']) await filas(page).filter({ hasText: destino }).first().click();
  await expect(detalle(page).locator('.capa')).toHaveCount(1);
  await expect(cartel(page)).toContainText('Puerto de Conxo');
  await expect(cartel(page)).toHaveCSS('clip-path', 'none');
});

test('cambia el minuto: la cifra cambia y el bus avanza hacia el poste', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  const x = async () => Number(/translate\(([\d.]+)/.exec((await cartel(page).locator('.bus').getAttribute('transform'))!)![1]);
  await expect(numero(page)).toHaveAccessibleName('5 minutos, en directo');
  const antes = await x();
  await page.clock.runFor(60_000);
  await expect(numero(page)).toHaveAccessibleName('4 minutos, en directo');
  await expect.poll(async () => Math.round(antes - (await x()))).toBe(27);
});

test('sin más buses hoy: el primero de mañana, y lo dice', async ({ page }) => {
  const noche = AHORA + 11 * 3600 + 55 * 60; // 23:52 del domingo
  await abrir(page, `/#/parada/${SENRA}`, { ahora: noche, directo: () => ({ edad: 2, llegadas: [] }) });
  await expect(cartel(page)).toContainText('Mañana, previsto');
  await expect(numero(page)).toHaveAccessibleName(/^Mañana, 0\d:\d\d, previsto$/);
  await expect(filas(page).first()).toContainText('Mañana, previsto');
});

test('una parada que no existe lo dice y deja volver', async ({ page }) => {
  let consultas = 0;
  await abrir(page, '/#/parada/999999', { directo: () => (consultas++, 'caido') });
  await expect(page.getByRole('heading', { name: 'No existe la parada 999999' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Favorita' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver las paradas' }).click();
  await expect(detalle(page)).toHaveCount(0);
  expect(consultas).toBe(0);
});

test('la favorita se conserva al recargar', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  const estrella = page.getByRole('button', { name: 'Favorita' });
  await expect(estrella).toHaveAttribute('aria-pressed', 'false');
  await estrella.click();
  await expect(estrella).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(estrella).toHaveAttribute('aria-pressed', 'true');
  await estrella.click();
  await page.reload();
  await expect(estrella).toHaveAttribute('aria-pressed', 'false');
});

for (const movimiento of ['no-preference', 'reduce'] as const) {
  test(`se vuelve con el botón y con el atrás del navegador (animaciones: ${movimiento})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: movimiento });
    await abrir(page, '/#/favoritas', { favoritas: [SENRA] });
    for (const volver of [() => page.getByRole('button', { name: 'Volver' }).click(), () => page.goBack()]) {
      await enlace(page).click();
      await expect(cartel(page)).toContainText('Puerto de Conxo');
      await expect(detalle(page)).toBeFocused();
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('hidden');
      await volver();
      await expect(detalle(page)).toHaveCount(0);
      await expect(enlace(page)).toBeFocused();
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('visible');
      expect(await colorBarra(page)).not.toBe('#7D4B27');
    }
  });
}

test('con el ratón apretado un rato, al volver encoge hasta el cartel y no solo se funde', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA] });
  const alto = (await enlace(page).boundingBox())!.height;
  await enlace(page).click({ delay: 200 }); // .pulsa lo encoge mientras tanto
  await expect(detalle(page)).toHaveAttribute('data-pose', 'abierta');
  expect(await detalle(page).evaluate((e) => parseFloat(e.style.getPropertyValue('--alto')))).toBeCloseTo(alto, 1);
  await page.evaluate(() => {
    const vistas = ((window as unknown as { poses: string[] }).poses = [] as string[]);
    new MutationObserver((m) => m.forEach((x) => vistas.push((x.target as HTMLElement).dataset.pose!))).observe(document.querySelector('.parada')!, { attributeFilter: ['data-pose'] });
  });
  await page.goBack();
  await expect(detalle(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { poses: string[] }).poses)).toEqual(['cartel']);
});

test('si se reabre mientras se cierra, se queda abierta', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA] });
  await enlace(page).click();
  await page.goBack();
  await page.goForward();
  await page.waitForTimeout(700); // más que cualquier cierre
  await expect(detalle(page)).toBeVisible();
  await expect(detalle(page)).toHaveAttribute('data-pose', 'abierta');
});

for (const [ancho, alto] of [[390, 664], [320, 568], [1280, 800]] as const) {
  test(`en una pantalla baja se ve al menos otro bus (${ancho}x${alto})`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await abrir(page, `/#/parada/${SENRA}`);
    const fila = (await filas(page).first().boundingBox())!;
    const menu = (await page.getByRole('navigation').boundingBox())!;
    expect(fila.y + fila.height).toBeLessThanOrEqual(menu.y);
    // Lo escrito no pisa el dibujo del poste.
    const cifra = (await numero(page).boundingBox())!;
    const poste = (await cartel(page).locator('.poste').boundingBox())!;
    expect(cifra.y + cifra.height).toBeLessThanOrEqual(poste.y + 2);
  });
}

test('mientras llega el directo dice que lo está buscando', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((bien) => (soltar = bien));
  await abrir(page, '/'); // instala las respuestas guardadas; esta va por delante
  await page.route('**/api/llegadas/*', async (r) => {
    await espera;
    await r.fallback();
  });
  await page.goto(`/#/parada/${SENRA}`);
  await expect(cartel(page)).toContainText('Buscando directo…');
  await expect(cartel(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  soltar();
  await expect(cartel(page)).toContainText('En directo');
});

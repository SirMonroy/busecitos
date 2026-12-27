import { expect, test, type Page } from '@playwright/test';
import { abrir, LLEGADAS, SENRA, type Opciones } from './preparar.ts';

const detalle = (page: Page) => page.locator('.parada');
const panel = (page: Page) => page.getByRole('region', { name: /^Paradas de la línea/ });
const boton = (page: Page) => page.getByRole('button', { name: 'Ver todas sus paradas' });
const aqui = (page: Page) => panel(page).locator('[aria-current="location"]');
const filas = (page: Page) => detalle(page).getByRole('list', { name: 'Siguientes buses' }).getByRole('button');

test('desde el cartel se ven todas las paradas del bus, con la tuya señalada y a la vista', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await boton(page).click();
  await expect(panel(page)).toHaveAccessibleName('Paradas de la línea 10, Puerto de Conxo');
  await expect(panel(page)).toBeFocused();
  await expect(panel(page).getByText('En directo', { exact: true })).toBeVisible();
  await expect(panel(page).getByText(/^Horas aproximadas/)).toBeAttached();
  await expect(aqui(page)).toContainText('Senra nº 14');
  await expect(aqui(page)).toContainText('5 minutos, en directo');
  await expect(aqui(page)).toBeInViewport();
  await expect(panel(page).getByText(/^El bus va por aquí/)).toHaveCount(1);
  await panel(page).getByRole('button', { name: /^Ver \d+ paradas anteriores$/ }).click();
  // Sale a las 11:30 y lleva unos 2 min de retraso.
  await expect(panel(page).getByRole('listitem').first()).toContainText('11:32');
  await expect(panel(page).getByRole('listitem').first()).toHaveClass('recorrido-pasada');
  await expect(panel(page).getByRole('listitem').last()).not.toHaveClass('recorrido-pasada');
});

test('tocar el cartel también las abre, y al volver sigue el mismo bus', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await filas(page).filter({ hasText: 'Figueiras' }).first().click();
  await detalle(page).locator('.cartel').click();
  await expect(panel(page)).toHaveAccessibleName('Paradas de la línea 9, Figueiras');
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect(boton(page)).toBeFocused();
  await expect(detalle(page).locator('.capa:not([aria-hidden])')).toContainText('Figueiras');
});

test('sin directo, las horas son las del horario y no se da ninguna parada por pasada', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`, { directo: () => 'caido' });
  await boton(page).click();
  await expect(panel(page).getByText('Horas del horario.')).toBeAttached();
  await expect(panel(page).getByText('Previsto', { exact: true })).toBeVisible();
  await expect(panel(page).getByText('En directo')).toHaveCount(0);
  await expect(panel(page).locator('.recorrido-pasada')).toHaveCount(0);
});

test('cuando el bus pasa por tu parada lo dice y el recorrido sigue abierto', async ({ page }) => {
  const opciones: Opciones = {};
  await abrir(page, `/#/parada/${SENRA}`, opciones);
  await boton(page).click();
  await expect(aqui(page)).toContainText('5 minutos');
  opciones.directo = () => ({ edad: 2, llegadas: LLEGADAS[SENRA]!.slice(1) });
  await page.clock.fastForward(6 * 60_000);
  await expect(panel(page).getByText('Ya ha pasado por tu parada')).toBeVisible();
  await expect(aqui(page)).toContainText('12:02');
});

test('tocar una parada del recorrido la abre, y se vuelve al recorrido', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await boton(page).click();
  await panel(page).getByRole('link').last().click();
  await expect(page.getByText('Parada 000599')).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  await page.goBack();
  await expect(aqui(page)).toContainText('Senra nº 14');
});

test('se puede entrar con el enlace, y volver lleva a la parada', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}/bus/20261227_000010_100001_1294_1798369230`);
  await expect(aqui(page)).toContainText('Senra nº 14');
  await expect(panel(page)).toBeFocused();
  await panel(page).getByRole('button', { name: 'Volver' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Senra nº 14' })).toBeVisible();
});

test('un viaje que no está en el horario lo dice y deja volver', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}/bus/20261227_000010_100001_999999_1798369230`);
  await expect(page.getByText('El horario no trae las paradas de este bus.')).toBeVisible();
  await page.getByRole('region').getByRole('button', { name: 'Volver' }).click();
  await expect(boton(page)).toBeVisible();
});

test('dice a cuántas paradas está el bus, y solo si va en directo', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  await expect(boton(page)).toContainText('El bus está a unas 3 paradas');
  await filas(page).filter({ hasText: 'Previsto' }).first().click();
  await expect(boton(page)).not.toContainText('El bus');
});

test('se puede ver una sola línea', async ({ page }) => {
  await abrir(page, `/#/parada/${SENRA}`);
  const filtro = page.getByRole('group', { name: 'Filtrar por línea' });
  await filtro.getByRole('button', { name: 'Línea 9', exact: true }).click();
  await expect(detalle(page).locator('.capa:not([aria-hidden])')).toContainText('Figueiras');
  for (const nombre of await filas(page).evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))) expect(nombre).toContain('línea 9,');
  await filtro.getByRole('button', { name: 'Todas' }).click();
  await expect(detalle(page).locator('.capa:not([aria-hidden])')).toContainText('Puerto de Conxo');
});

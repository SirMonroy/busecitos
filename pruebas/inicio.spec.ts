import { expect, test, type Page } from '@playwright/test';
import { abrir, CLINICO, LLEGADAS, SENRA, type Opciones } from './preparar.ts';

const GALICIA = '000410'; // Praza de Galicia nº 3
const JUNTO_A_SENRA = { latitude: 42.8768, longitude: -8.54497 };

const filas = (page: Page) => page.getByRole('main').getByRole('listitem');
const buscador = (page: Page) => page.getByRole('searchbox', { name: 'Buscar parada' });
const cercanas = (page: Page) => page.getByRole('button', { name: 'Ver paradas cercanas' });

test('sin favoritas ni ubicación explica qué hacer y no consulta nada', async ({ page }) => {
  const pedidas: string[] = [];
  page.on('request', (r) => r.url().includes('/api/') && pedidas.push(r.url()));
  await abrir(page);
  await expect(page.getByRole('heading', { name: '¿Dónde coges el bus?' })).toBeVisible();
  await expect(cercanas(page)).toBeVisible();
  await expect(filas(page)).toHaveCount(0);
  expect(pedidas).toEqual([]);
});

test('las favoritas salen en su orden, la primera en grande, y se abren', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO] });
  await expect(filas(page)).toHaveCount(2);
  await expect(filas(page).first().getByRole('link')).toHaveAccessibleName('Senra nº 14: Línea 10, Puerto de Conxo, 5 minutos, en directo');
  const clinico = filas(page).nth(1).getByRole('link');
  await expect(clinico).toContainText('Línea C2, Vite, 42 minutos, en directo');
  await expect(clinico).toHaveAttribute('href', `#/parada/${CLINICO}`);
  await clinico.click();
  await expect(page).toHaveURL(`/#/parada/${CLINICO}`);
  await page.goBack();
  await expect(page).toHaveURL('/#/favoritas');
  await expect(filas(page)).toHaveCount(2);
});

test('la ubicación no se pide al arrancar, solo al pulsar el botón', async ({ page }) => {
  await page.addInitScript(() => {
    const llamadas = ((window as unknown as { llamadas: number[] }).llamadas = [] as number[]);
    navigator.geolocation.getCurrentPosition = (_, mal) => {
      llamadas.push(1);
      mal?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
    };
  });
  const llamadas = () => page.evaluate(() => (window as unknown as { llamadas: number[] }).llamadas.length);
  await abrir(page);
  await expect(cercanas(page)).toBeVisible();
  expect(await llamadas()).toBe(0);
  await cercanas(page).click();
  await expect(page.getByText('Sin permiso de ubicación.')).toBeVisible();
  expect(await llamadas()).toBe(1);
  await buscador(page).fill('senra');
  await expect(filas(page)).toHaveCount(2);
});

test.describe('con el permiso de ubicación ya dado', () => {
  test.use({ permissions: ['geolocation'], geolocation: JUNTO_A_SENRA });

  test('salen 5 cercanas sin pulsar nada, y las favoritas con su nombre', async ({ page }) => {
    await abrir(page, '/', { favoritas: [GALICIA], nombres: { [GALICIA]: 'Trabajo' } });
    await expect(filas(page)).toHaveCount(5);
    await expect(filas(page).first().getByRole('link')).toHaveAccessibleName(/^Senra nº 14, a \d+ m:/);
    await expect(filas(page).filter({ hasText: 'Trabajo' })).toContainText(/a \d+ m/);
    await expect(cercanas(page)).toHaveCount(0);
  });

  test('lejos de Santiago lo dice', async ({ page, context }) => {
    await context.setGeolocation({ latitude: 42.24, longitude: -8.72 });
    await abrir(page);
    await expect(page.getByText('No hay paradas a menos de 1 km de donde estás.')).toBeVisible();
    await expect(filas(page)).toHaveCount(0);
  });
});

test('busca sin tildes y por código, y borra', async ({ page }) => {
  await abrir(page);
  await buscador(page).fill('fontinas ceip');
  await expect(filas(page)).toHaveCount(2);
  await expect(filas(page).first()).toContainText('Rúa das Fontiñas (CEIP Monte dos Postes 1)');
  await buscador(page).fill('599');
  await expect(filas(page).first()).toContainText('Senra nº 14');
  await expect(filas(page).first()).toContainText('Parada 000599');
  await page.getByRole('button', { name: 'Borrar la búsqueda' }).click();
  await expect(buscador(page)).toHaveValue('');
  await expect(buscador(page)).toBeFocused();
  await expect(filas(page)).toHaveCount(0);
});

test('una búsqueda sin resultados lo dice', async ({ page }) => {
  await abrir(page);
  await buscador(page).fill('xyz');
  await expect(page.getByText('No hay ninguna parada con «xyz».')).toBeVisible();
  await expect(filas(page)).toHaveCount(0);
});

test('con el directo caído lo dice y enseña el horario; al volver, se quita', async ({ page }) => {
  const opciones: Opciones = { favoritas: [SENRA, CLINICO], directo: () => 'caido' };
  await abrir(page, '/#/favoritas', opciones);
  const aviso = page.getByText('Sin datos en directo. Las horas son las del horario.');
  await expect(aviso).toBeVisible();
  await expect(filas(page).nth(1)).toContainText('previsto');
  await expect(filas(page).nth(1)).not.toContainText('minutos');
  opciones.directo = (id) => ({ edad: 2, llegadas: LLEGADAS[id]! });
  await page.clock.fastForward(16_000);
  await expect(aviso).toHaveCount(0);
  await expect(filas(page).nth(1)).toContainText('en directo');
});

test('sin conexión lo dice, con la fecha del horario', async ({ page, context }) => {
  const opciones: Opciones = { favoritas: [SENRA, CLINICO] };
  await abrir(page, '/#/favoritas', opciones);
  await expect(filas(page).nth(1)).toContainText('en directo');
  opciones.directo = () => 'caido';
  await context.setOffline(true);
  await page.clock.fastForward(65_000);
  await expect(page.getByText('Sin conexión. Horario guardado del 25 de diciembre de 2026.')).toBeVisible();
  await expect(filas(page).nth(1)).not.toContainText('en directo');
});

test('solo consulta las paradas que se ven', async ({ page }) => {
  const pedidas: string[] = [];
  const ids = [SENRA, CLINICO, GALICIA, '000598', '000409', '000276', '000247', '000197', '000135'];
  await abrir(page, '/#/favoritas', {
    favoritas: ids,
    directo: (id) => {
      pedidas.push(id);
      return { edad: 2, llegadas: LLEGADAS[id] ?? [] };
    },
  });
  await expect(filas(page)).toHaveCount(ids.length);
  await expect.poll(() => pedidas).toContain(GALICIA);
  expect(pedidas).not.toContain('000135');

  await filas(page).last().scrollIntoViewIfNeeded();
  await expect.poll(() => pedidas).toContain('000135');

  // Con una parada abierta encima, solo se consulta esa.
  await filas(page).last().getByRole('link').click();
  await expect(page).toHaveURL('/#/parada/000135');
  await page.clock.fastForward(1000);
  await page.waitForTimeout(100);
  pedidas.length = 0;
  await page.clock.fastForward(16_000);
  await expect.poll(() => pedidas).toContain('000135');
  expect(new Set(pedidas)).toEqual(new Set(['000135']));
});

test('sin más buses hoy enseña los de mañana', async ({ page }) => {
  await abrir(page, '/#/favoritas', { ahora: 1798412100, favoritas: [SENRA, CLINICO] }); // domingo, 23:55
  await expect(filas(page).nth(1)).toContainText('Mañana');
});

test('en gallego y a 320 px nada se sale de la pantalla', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO], idioma: 'gl' });
  await expect(filas(page).nth(1)).toContainText('Liña 1');
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('las últimas búsquedas quedan a mano, y se pueden borrar', async ({ page }) => {
  await abrir(page);
  for (const [texto, parada] of [['599', 'Senra nº 14'], ['hospital clinico', 'Hospital Clínico']] as const) {
    await buscador(page).fill(texto);
    await filas(page).filter({ hasText: parada }).first().getByRole('link').click();
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page.locator('.parada')).toHaveCount(0);
  }
  await page.reload();
  const ultimas = page.getByRole('region', { name: 'Últimas búsquedas' });
  await expect(ultimas.getByRole('listitem')).toHaveCount(2);
  await expect(ultimas.getByRole('listitem').first()).toContainText('Hospital Clínico');
  await expect(cercanas(page)).toBeVisible();
  await page.getByRole('button', { name: 'Borrar las últimas búsquedas' }).click();
  await expect(ultimas).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '¿Dónde coges el bus?' })).toBeVisible();
});

test('una favorita se encuentra por el nombre que le has puesto', async ({ page }) => {
  await abrir(page, '/', { favoritas: [CLINICO], nombres: { [CLINICO]: 'Prácticas' } });
  await buscador(page).fill('practicas');
  await expect(filas(page)).toHaveCount(1);
  await expect(filas(page).first()).toContainText('Prácticas Hospital Clínico');
});

test('sin ubicación, Paradas enseña tus favoritas en vez de una pantalla vacía', async ({ page }) => {
  await abrir(page, '/', { favoritas: [SENRA, CLINICO] });
  await expect(page.getByRole('heading', { name: 'Tus favoritas' })).toBeVisible();
  await expect(filas(page)).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '¿Dónde coges el bus?' })).toHaveCount(0);
  await expect(cercanas(page)).toBeVisible();
});

test('la primera vez explica los colores y lleva a "Ir a"', async ({ page }) => {
  await abrir(page);
  await expect(page.getByText('Con color y minutos: el bus va en directo.')).toBeVisible();
  await page.getByRole('link', { name: '¿A dónde vas?' }).click();
  await expect(page).toHaveURL('/#/ir');
});

test('cada bus dice hacia dónde va, sin cortarse', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO] });
  const destinos = page.locator('.casilla-destino');
  await expect(destinos).toHaveCount(3);
  await expect(destinos.last()).toHaveText('Vite');
  expect(await destinos.evaluateAll((d) => d.every((x) => x.scrollHeight <= x.clientHeight + 1))).toBe(true);
});

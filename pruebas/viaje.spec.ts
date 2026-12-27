import { devices, expect, test, type Page } from '@playwright/test';
import { crearIndice, proximasSalidas } from '../core/horario.ts';
import type { Llegada } from '../core/llegadas.ts';
import { abrir, AHORA, horario, type Opciones } from './preparar.ts';

const burbuja = (page: Page) => page.locator('.burbuja');

async function elegir(page: Page, campo: 'Desde' | 'Hasta', buscar: string, fila: RegExp) {
  await page.getByRole('button', { name: new RegExp(`^${campo}`) }).click();
  await page.getByRole('searchbox').fill(buscar);
  await page.getByRole('main').getByRole('listitem').getByRole('button', { name: fila }).first().click();
}
async function seguirAlAeropuerto(page: Page, opciones: Opciones = {}) {
  await abrir(page, '/#/ir', opciones);
  await elegir(page, 'Desde', 'intermodal', /^Estación Intermodal/);
  await elegir(page, 'Hasta', 'aeropuerto', /^Aeropuerto/);
  await page.getByRole('button', { name: 'Seguir este viaje' }).click();
  await expect(page.getByRole('heading', { name: 'Hacia Aeropuerto' })).toBeVisible();
}

/** Un navegador que da permiso y se suscribe sin salir a internet. */
async function conAvisos(page: Page, permiso: NotificationPermission = 'granted') {
  const llamadas: { metodo: string; ruta: string; dato: unknown }[] = [];
  let sigue = true;
  await page.route('**/api/viajes**', (r) => {
    const { pathname } = new URL(r.request().url());
    llamadas.push({ metodo: r.request().method(), ruta: pathname, dato: r.request().postDataJSON() });
    if (pathname.endsWith('/clave')) return r.fulfill({ json: { clave: 'BAAA' } });
    return r.fulfill({ json: r.request().method() === 'GET' ? { sigue } : { id: 'f'.repeat(64) } });
  });
  await page.route('**/api/viajes/**', (r) => r.fallback());
  await page.addInitScript((respuesta) => {
    const suscripcion = { options: {}, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }) };
    Notification.requestPermission = async () => respuesta;
    navigator.serviceWorker.getRegistration = async () =>
      ({ getNotifications: async () => [], pushManager: { getSubscription: async () => null, subscribe: async () => suscripcion } }) as unknown as ServiceWorkerRegistration;
  }, permiso);
  return { llamadas, parado: () => (sigue = false) };
}

test('se sigue un viaje: la burbuja sale en todas las pestañas y cuenta las paradas', async ({ page }) => {
  await conAvisos(page);
  await seguirAlAeropuerto(page);
  await expect(burbuja(page)).toHaveCount(0); // ya se está viendo entero
  await expect(page.locator('.viaje-titulo')).toHaveText('Sube en Hórreo (Est. Intermodal)'); // la hora ya va en grande
  await expect(page.getByText('Previsto', { exact: true })).toBeVisible();
  for (const pestana of ['Paradas', 'Favoritas', 'Mapa', 'Más']) {
    await page.getByRole('link', { name: pestana, exact: true }).click();
    await expect(burbuja(page)).toContainText(/Línea 2 a las \d\d:\d\d/);
  }
  const quedan = async () => Number(/Quedan? (\d+)/.exec((await burbuja(page).textContent())!)?.[1] ?? NaN);
  for (let i = 0; i < 12 && Number.isNaN(await quedan()); i++) await page.clock.runFor('00:05:00');
  await expect(burbuja(page)).toContainText(/Baja hacia las \d\d:\d\d en AEROPORTO/);
  const antes = await quedan();
  await page.clock.runFor('00:05:00');
  expect(await quedan()).toBeLessThan(antes);
  await burbuja(page).click();
  await expect(page.getByRole('region', { name: 'Paradas de la línea 2' }).getByRole('listitem').last()).toContainText('AEROPORTO');
  await page.reload(); // el sistema puede cerrar la app: al volver sigue ahí
  await expect(page.getByRole('heading', { name: 'Hacia Aeropuerto' })).toBeVisible();
  await page.clock.runFor('01:00:00');
  await expect(page.getByText('Ahora no sigues ningún viaje')).toBeVisible();
});

test('en directo: con el color de la línea y la hora del bus; si cae, lo dice', async ({ page }) => {
  let llegadas: Llegada[] = [];
  let primera = '';
  const opciones: Opciones = { directo: (id) => ((primera ||= id), { edad: 2, llegadas: id === primera ? llegadas : [] }) };
  await seguirAlAeropuerto(page, opciones);
  const paso = proximasSalidas(crearIndice(horario), primera, AHORA, 20).find((p) => p.linea.nombre === '2')!;
  llegadas = [{ viaje: paso.viaje, fecha: paso.fecha, destino: paso.destino, prevista: paso.hora, estimada: paso.hora + 180, bus: true }];
  await page.clock.runFor(16_000);
  await expect(page.locator('.viaje-cartel')).toContainText('En directo');
  await expect(page.locator('.viaje-cartel')).toHaveCSS('background-color', 'rgb(13, 63, 107)');
  await page.getByRole('link', { name: 'Paradas', exact: true }).click();
  await expect(burbuja(page)).toHaveCSS('background-color', 'rgb(13, 63, 107)');
  await burbuja(page).click();
  opciones.directo = () => 'caido';
  await page.clock.runFor(200_000);
  await expect(page.locator('.viaje-cartel')).toContainText('Sin datos en directo');
  await expect(page.locator('.viaje-cartel')).not.toHaveCSS('background-color', 'rgb(13, 63, 107)');
});

test('con permiso encarga los avisos, sin decir a dónde se va; al dejarlo, lo borra', async ({ page }) => {
  const { llamadas } = await conAvisos(page);
  await seguirAlAeropuerto(page);
  await expect(page.getByText(/notificación que se actualiza sola/)).toBeVisible();
  const { dato } = llamadas.find((l) => l.metodo === 'POST')!;
  expect(dato).toMatchObject({ idioma: 'es', continuo: true, suscripcion: { endpoint: 'https://fcm.googleapis.com/x' }, viaje: { buses: [{ linea: '000002' }] } });
  expect(JSON.stringify(dato)).not.toContain('Aeropuerto');
  await page.getByRole('button', { name: 'Dejar de seguir' }).click();
  await expect(page).toHaveURL('/#/ir');
  await expect(burbuja(page)).toHaveCount(0);
  await expect.poll(() => llamadas.some((l) => l.metodo === 'DELETE' && l.ruta === `/api/viajes/${'f'.repeat(64)}`)).toBe(true);
});

test('si se dejó de seguir desde la notificación, al volver ya no está', async ({ page }) => {
  const { parado } = await conAvisos(page);
  await seguirAlAeropuerto(page);
  await expect(page.getByText(/notificación que se actualiza sola/)).toBeVisible();
  parado();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Ahora no sigues ningún viaje')).toBeVisible();
});

test('sin permiso lo dice, y el viaje se sigue igual', async ({ page }) => {
  await conAvisos(page, 'denied');
  await seguirAlAeropuerto(page);
  await expect(page.getByText('No hay permiso para mandarte avisos.')).toBeVisible();
  await page.getByRole('link', { name: 'Paradas', exact: true }).click();
  await expect(burbuja(page)).toBeVisible();
});

test('si los avisos fallan lo dice y se puede repetir', async ({ page }) => {
  await conAvisos(page);
  await page.route('**/api/viajes', (r) => r.fulfill({ status: 503, json: {} }), { times: 1 });
  await seguirAlAeropuerto(page);
  await expect(page.getByText('No se han podido activar los avisos.')).toBeVisible();
  await page.getByRole('button', { name: 'Activar avisos' }).click();
  await expect(page.getByText(/notificación que se actualiza sola/)).toBeVisible();
});

test('si la app se cerró mientras se activaban los avisos, al volver se pueden activar', async ({ page }) => {
  await conAvisos(page);
  await page.route('**/api/viajes', () => {}, { times: 1 }); // nunca responde
  await seguirAlAeropuerto(page);
  await expect(page.getByText('Activando los avisos…')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Activar avisos' }).click();
  await expect(page.getByText(/notificación que se actualiza sola/)).toBeVisible();
});

test('si hay que ir andando a la parada, dice cuándo salir y cuenta igual que "Ir a"', async ({ page }) => {
  await abrir(page, '/#/ir');
  await elegir(page, 'Desde', 'obradoiro', /Obradoiro/);
  await elegir(page, 'Hasta', 'aeropuerto', /^Aeropuerto/);
  const falta = page.locator('.propuesta-resumen strong').first();
  await expect(falta).toHaveText(/^Sal en \d+ min$/);
  const texto = (await falta.textContent())!;
  await page.getByRole('button', { name: 'Seguir este viaje' }).click();
  await expect(page.locator('.viaje-titulo')).toHaveText(texto);
  for (let i = 0; i < 70 && (await page.locator('.viaje-titulo').textContent()) !== 'Sal ya'; i++) await page.clock.runFor('00:01:00');
  await expect(page.locator('.viaje-titulo')).toHaveText('Sal ya');
});

test('en un iPhone sin instalar explica que hay que instalarla', async ({ browser }) => {
  const { userAgent, viewport } = devices['iPhone 15']!;
  const contexto = await browser.newContext({ userAgent, viewport, locale: 'es-ES', serviceWorkers: 'block' });
  const page = await contexto.newPage();
  await page.addInitScript(() => delete (window as { PushManager?: unknown }).PushManager);
  await seguirAlAeropuerto(page);
  await page.getByRole('link', { name: 'Cómo instalarla' }).click();
  await expect(page.getByRole('heading', { name: 'Instalar Busecitos' })).toBeVisible();
  await contexto.close();
});

test('un viaje de mañana no se puede seguir todavía', async ({ page }) => {
  await abrir(page, '/#/ir');
  await elegir(page, 'Desde', 'intermodal', /^Estación Intermodal/);
  await elegir(page, 'Hasta', 'aeropuerto', /^Aeropuerto/);
  await page.getByText('Salir a las').click();
  await page.getByLabel('Día y hora de salida').fill('2026-12-28T12:00');
  await expect(page.getByRole('button', { name: 'Compartir el viaje' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Seguir este viaje' })).toHaveCount(0);
});

test('la burbuja no tapa el final de las pantallas, ni en un móvil estrecho', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seguirAlAeropuerto(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('link', { name: 'Más', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Más Beta' })).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const ultimo = (await page.getByRole('main').locator('p').last().boundingBox())!;
  expect(ultimo.y + ultimo.height).toBeLessThanOrEqual((await burbuja(page).boundingBox())!.y);
});

test('marca de beta en Más', async ({ page }) => {
  await abrir(page, '/#/mas');
  await expect(page.getByRole('heading', { name: 'Más Beta' })).toBeVisible();
});

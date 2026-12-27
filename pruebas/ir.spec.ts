import { expect, test, type Page } from '@playwright/test';
import type { Llegada } from '../core/llegadas.ts';
import { abrir, AHORA, type Opciones } from './preparar.ts';

const OBRADOIRO = { latitude: 42.88021, longitude: -8.5455 };

const propuestas = (page: Page) => page.getByRole('region', { name: 'Cómo llegar' }).getByRole('button', { name: /De \d\d:/ });
async function elegir(page: Page, campo: 'Desde' | 'Hasta', buscar: string, fila: RegExp | string) {
  await page.getByRole('button', { name: new RegExp(`^${campo}`) }).click();
  if (buscar) await page.getByRole('searchbox').fill(buscar);
  await page.getByRole('main').getByRole('listitem').getByRole('button', { name: fila }).first().click();
}

async function intermodalAeropuerto(page: Page, opciones: Opciones = {}) {
  await abrir(page, '/#/ir', opciones);
  await elegir(page, 'Desde', 'intermodal', /^Estación Intermodal/);
  await elegir(page, 'Hasta', '', /^Aeropuerto( Reciente)?$/);
}

test('de la estación al aeropuerto: propone la línea 2 y enseña los pasos', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await intermodalAeropuerto(page);
  await expect(propuestas(page).first()).toHaveAccessibleName(/^De \d\d:\d\d a \d\d:\d\d, \d+ min\. Línea 2/);
  await expect(propuestas(page).first()).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Baja en AEROPORTO')).toBeVisible();
  await expect(page.getByText('Llegas a Aeropuerto')).toBeVisible();
  await expect(page.getByText(/^Previsto · /)).toBeVisible();
  await expect(page.getByText('En directo')).toHaveCount(0);
  await propuestas(page).first().click();
  await expect(page.getByText('Baja en AEROPORTO')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('el plan se queda igual al volver de una parada, y no cambia solo', async ({ page }) => {
  await intermodalAeropuerto(page);
  // La cuenta atrás sí se mueve; el viaje, no.
  const antes = new RegExp(/^De .*? min\. Línea \w+/.exec((await propuestas(page).first().textContent())!)![0]);
  await page.getByRole('link', { name: 'AEROPORTO' }).click();
  await expect(page).toHaveURL('/#/parada/000321');
  await page.goBack();
  await expect(propuestas(page).first()).toHaveText(antes);
  await page.clock.runFor('01:00:00');
  await expect(propuestas(page).first()).toHaveText(antes);
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(propuestas(page).first()).not.toHaveText(antes);
});

test('el bus en directo se distingue y trae su hora', async ({ page }) => {
  const pedidas: string[] = [];
  let llegadas: Llegada[] = [];
  const opciones: Opciones = { directo: (id) => (pedidas.push(id), { edad: 2, llegadas: id === pedidas[0] ? llegadas : [] }) };
  await intermodalAeropuerto(page, opciones);
  await expect.poll(() => pedidas.length).toBeGreaterThan(0);
  // El mismo viaje que propone el planificador, con 3 minutos de retraso.
  const { crearIndice, proximasSalidas } = await import('../core/horario.ts');
  const { horario } = await import('./preparar.ts');
  const paso = proximasSalidas(crearIndice(horario), pedidas[0]!, AHORA, 20).find((p) => p.linea.nombre === '2')!;
  llegadas = [{ viaje: paso.viaje, fecha: paso.fecha, destino: paso.destino, prevista: paso.hora, estimada: paso.hora + 180, bus: true }];
  await page.clock.runFor(16_000);
  await expect(page.getByText(/^En directo · /)).toBeVisible();
  await expect(page.getByText(/^Según horario, /)).toBeVisible();
  opciones.directo = () => 'caido';
  await page.clock.runFor(90_000);
  await expect(page.getByText(/^Sin datos en directo · /)).toBeVisible();
});

test('salir y llegar a una hora, en hora de Santiago aunque el móvil esté en otra zona', async ({ page }) => {
  await intermodalAeropuerto(page);
  await page.getByText('Llegar a las').click();
  const hora = page.getByLabel('Día y hora de llegada');
  await expect(hora).toHaveValue('2026-12-27T13:00');
  await hora.fill('2026-12-27T12:01');
  await expect(page.getByText('Ya no da tiempo a llegar a esa hora.')).toBeVisible();
  await hora.fill('2026-12-28T12:00');
  await expect(propuestas(page).first()).toHaveAccessibleName(/^Mañana\. De 11:\d\d a 1[12]:\d\d/);
  await page.getByText('Salir a las').click();
  await expect(page.getByLabel('Día y hora de salida')).toHaveValue('2026-12-28T12:00');
  await expect(propuestas(page).first()).toHaveAccessibleName(/^Mañana\. De 12:\d\d a 12:\d\d/);
});

test('intercambia, avisa si es el mismo sitio y recuerda cuánto se quiere andar', async ({ page }) => {
  await intermodalAeropuerto(page);
  await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click();
  await expect(page.getByRole('button', { name: /^Desde Aeropuerto/ })).toBeVisible();
  await expect(page.getByText('Sube en AEROPORTO')).toBeVisible();
  await elegir(page, 'Hasta', '', /^Aeropuerto( Reciente)?$/);
  await expect(page.getByText('El origen y el destino son el mismo sitio.')).toBeVisible();
  await page.getByText('30', { exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('busecitos.andar'))).toBe('"30"');
});

test('las calles solo se buscan al pulsar el botón', async ({ page }) => {
  const pedidas: string[] = [];
  await page.route('**/api/direcciones?*', (r) => {
    const { searchParams } = new URL(r.request().url());
    pedidas.push(searchParams.toString());
    if (searchParams.has('id')) return r.fulfill({ json: { lat: 42.8724, lon: -8.5447 } });
    return r.fulfill({ json: [{ id: 'abc', tipo: 'callejero', portal: 0, nombre: 'CALLE DE PRUEBA', punto: null }] });
  });
  await abrir(page, '/#/ir');
  await elegir(page, 'Hasta', '', /^Aeropuerto( Reciente)?$/);
  await page.getByRole('button', { name: /^Desde/ }).click();
  await page.getByRole('searchbox').fill('calle de prueba');
  expect(pedidas).toEqual([]);
  await page.getByRole('button', { name: 'Buscar la calle «calle de prueba»' }).click();
  await page.getByRole('button', { name: /^CALLE DE PRUEBA/ }).click();
  await expect(propuestas(page).first()).toBeVisible();
  expect(pedidas).toEqual(['q=calle+de+prueba', 'id=abc&tipo=callejero&portal=0']);
});

test('si no se pueden buscar calles lo dice, y las paradas siguen valiendo', async ({ page }) => {
  await page.route('**/api/direcciones?*', (r) => r.fulfill({ status: 502, json: {} }));
  await abrir(page, '/#/ir/hasta');
  await page.getByRole('searchbox').fill('senra');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('Ahora no se pueden buscar calles.')).toBeVisible();
  await page.getByRole('button', { name: /^Senra nº 14/ }).click();
  await expect(page).toHaveURL('/#/ir');
  await expect(page.getByRole('button', { name: /^Hasta Senra nº 14/ })).toBeVisible();
});

test('ubicación denegada: se puede elegir otro sitio', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, mal) => mal?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError);
  });
  await abrir(page, '/#/ir');
  await elegir(page, 'Hasta', '', /^Aeropuerto( Reciente)?$/);
  await elegir(page, 'Desde', '', 'Mi ubicación');
  await expect(page.getByText('Sin permiso de ubicación.')).toBeVisible();
  await elegir(page, 'Desde', 'senra', /^Senra nº 14/);
  await expect(propuestas(page).first()).toBeVisible();
});

test.describe('con el permiso de ubicación ya dado', () => {
  test.use({ permissions: ['geolocation'] });

  test('sale de donde estás, y solo se mueve al actualizar', async ({ page }) => {
    // El navegador puede devolver la posición de hace un rato; así cada petición da la que toca.
    await page.addInitScript((aqui) => {
      const w = window as unknown as { aqui: typeof aqui };
      w.aqui = aqui;
      navigator.geolocation.getCurrentPosition = (bien) => bien({ coords: w.aqui } as GeolocationPosition);
    }, OBRADOIRO);
    await abrir(page, '/#/ir');
    await expect(page.getByRole('button', { name: 'Desde Mi ubicación' })).toBeVisible();
    await elegir(page, 'Hasta', '', /^Hospital Clínico/);
    await expect(page.getByText(/^Anda \d+ min hasta /).first()).toBeVisible();
    await page.evaluate(() => Object.assign((window as unknown as { aqui: object }).aqui, { latitude: 42.86926, longitude: -8.56518 }));
    await expect(page.getByText(/^Anda \d+ min hasta /).first()).toBeVisible();
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByText('El origen y el destino son el mismo sitio.')).toBeVisible();
  });
});

test('sale en gallego', async ({ page }) => {
  await abrir(page, '/#/ir', { idioma: 'gl' });
  await expect(page.getByText('Escolle de onde saes e a onde vas')).toBeVisible();
});

test('cuenta atrás, y buses más tarde y antes', async ({ page }) => {
  await intermodalAeropuerto(page);
  const primera = propuestas(page).first();
  await expect(primera).toHaveAccessibleName(/Sal (ya|en \d+ min)/);
  const antes = await primera.textContent();
  const salida = (texto: string | null) => /De (\d\d:\d\d)/.exec(texto!)![1]!;
  await page.getByRole('button', { name: 'Más tarde' }).click();
  await expect(primera).not.toHaveText(antes!);
  expect(salida(await primera.textContent()) > salida(antes)).toBe(true);
  await page.getByRole('button', { name: 'Antes', exact: true }).click();
  await expect.poll(async () => salida(await primera.textContent())).toBe(salida(antes));
});

test('recuerda los últimos sitios en el móvil, y se pueden borrar', async ({ page }) => {
  await intermodalAeropuerto(page);
  await page.reload();
  await page.getByRole('button', { name: /^Hasta/ }).click();
  const filas = page.getByRole('main').getByRole('listitem');
  await expect(filas.nth(1)).toHaveText('AeropuertoReciente');
  await expect(filas.filter({ hasText: /^Aeropuerto/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Borrar los recientes' }).click();
  await expect(page.getByText('Reciente', { exact: true })).toHaveCount(0);
  await expect(filas.filter({ hasText: /^Aeropuerto$/ })).toHaveCount(1);
});

test('comparte el viaje', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async (dato) => void ((window as unknown as { compartido: unknown }).compartido = dato);
  });
  await intermodalAeropuerto(page);
  await page.getByRole('button', { name: 'Compartir el viaje' }).click();
  const { text } = await page.evaluate(() => (window as unknown as { compartido: { text: string } }).compartido);
  expect(text).toMatch(/^Voy a Aeropuerto en bus\. Salgo a las \d\d:\d\d y llego sobre las \d\d:\d\d\.\n\d\d:\d\d Línea 2: .* → AEROPORTO \(\d\d:\d\d\)$/);
});

test('cabe en un móvil estrecho', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, '/#/ir');
  await elegir(page, 'Desde', 'aeropuerto', /^Aeropuerto/);
  await elegir(page, 'Hasta', 'clínico', /^Hospital Clínico/);
  await expect(propuestas(page).first()).toBeVisible();
  const sobra = await propuestas(page).evaluateAll((botones) => Math.max(...botones.map((b) => b.scrollWidth - b.clientWidth)));
  expect(sobra).toBe(0);
});

test('si está al lado propone ir andando', async ({ page }) => {
  await abrir(page, '/#/ir');
  await elegir(page, 'Desde', 'obradoiro', /^Praza do Obradoiro/);
  await elegir(page, 'Hasta', 'alameda', /^Alameda/);
  await expect(page.getByText('Está cerca: ningún bus te lleva antes que andando.')).toBeVisible();
  await expect(propuestas(page)).toHaveCount(1);
  await expect(propuestas(page)).toHaveAccessibleName(/Andando$/);
});

test('de noche propone andar algo más antes que esperar a mañana, y lo dice', async ({ page }) => {
  await abrir(page, '/#/ir', { ahora: 1798581600 }); // martes 29-12-2026, 23:00
  await elegir(page, 'Desde', 'aeropuerto', /^Aeropuerto/);
  await elegir(page, 'Hasta', 'obradoiro', /Obradoiro/);
  await expect(page.getByText(/^Andando 15 min como mucho .* La primera opción pide andar \d\d min\.$/)).toBeVisible();
  await expect(propuestas(page).first()).toHaveAccessibleName(/^De 23:\d\d a 23:\d\d/);
  await expect(propuestas(page)).toHaveCount(3); // esa, la de mañana y andando
  await propuestas(page).nth(1).click();
  await expect(page.getByText(/^Espera \d+ min aquí$/)).toBeVisible();
});

test('al recargar no se pierde la ruta, y caduca a las dos horas', async ({ page }) => {
  await intermodalAeropuerto(page);
  const antes = (await propuestas(page).first().textContent())!;
  await page.reload();
  await expect(propuestas(page).first()).toHaveText(antes);
  await page.clock.install({ time: (AHORA + 7300) * 1000 });
  await page.reload();
  await expect(page.getByText('Elige un sitio')).toHaveCount(2);
});

test.describe('con ubicación, al recargar', () => {
  test.use({ permissions: ['geolocation'], geolocation: OBRADOIRO });
  test('no guarda dónde estás: lo vuelve a buscar', async ({ page }) => {
    await abrir(page, '/#/ir');
    await elegir(page, 'Hasta', 'aeropuerto', /^Aeropuerto/);
    await expect(propuestas(page).first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('busecitos.ruta'))).not.toContain('42.88021');
    await page.reload();
    await expect(page.getByRole('button', { name: /^Desde/ })).toContainText('Mi ubicación');
    await expect(propuestas(page).first()).toBeVisible();
  });
});

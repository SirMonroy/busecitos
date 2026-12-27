import { expect, test } from '@playwright/test';
import { abrir, CLINICO, SENRA } from './preparar.ts';

// Ampliar la pantalla al 150 % o al 200 % en un móvil es como tener una de 260 o 195 px de ancho.
for (const ancho of [260, 195]) {
  test(`con la pantalla ampliada nada se sale (${ancho} px)`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 560 });
    await abrir(page, '/', { favoritas: [SENRA, CLINICO] });
    const mirar = async (donde: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth), donde).toBeLessThanOrEqual(ancho);
      const fuera = await page.locator('.menu-pestana').evaluateAll((p, w) => p.filter((x) => x.getBoundingClientRect().right > w || x.getBoundingClientRect().width < 30).length, ancho);
      expect(fuera, donde).toBe(0);
    };
    await expect(page.getByRole('heading', { name: 'Tus favoritas' })).toBeVisible();
    await mirar('Paradas');
    for (const pestana of ['Favoritas', 'Más', 'Ir a']) {
      await page.getByRole('link', { name: pestana, exact: true }).click(); // el nombre sigue ahí para el lector de pantalla
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await mirar(pestana);
      if (pestana !== 'Favoritas') continue;
      await page.getByRole('button', { name: 'Editar' }).click();
      await page.getByRole('button', { name: /^Icono de Senra/ }).click();
      await mirar('elegir icono');
    }
    for (const [campo, buscar, fila] of [['Desde', 'intermodal', /^Estación Intermodal/], ['Hasta', 'aeropuerto', /^Aeropuerto/]] as const) {
      await page.getByRole('button', { name: new RegExp(`^${campo}`) }).click();
      await page.getByRole('searchbox').fill(buscar);
      await page.getByRole('main').getByRole('listitem').getByRole('button', { name: fila }).first().click();
    }
    await expect(page.getByText('Llegas a Aeropuerto')).toBeVisible();
    await mirar('la ruta');
    await page.getByRole('button', { name: 'Seguir este viaje' }).click();
    await expect(page.locator('.viaje-numero')).toBeVisible();
    await mirar('Tu viaje');
    const texto = (await page.locator('.viaje-titulo').boundingBox())!;
    const cifra = (await page.locator('.viaje-numero').boundingBox())!;
    expect(texto.y + texto.height <= cifra.y || texto.x + texto.width <= cifra.x).toBe(true);
    await page.goto('/#/linea/000001');
    await expect(page.locator('.linea-horas').first()).toBeVisible();
    await mirar('una línea');
    await page.goto(`/#/parada/${SENRA}`);
    await expect(page.locator('.parada')).toBeVisible();
    await mirar('una parada');
  });
}

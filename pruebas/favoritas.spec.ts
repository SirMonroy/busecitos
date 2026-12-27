import { expect, test, type Page } from '@playwright/test';
import { abrir, CLINICO, SENRA } from './preparar.ts';

const filas = (page: Page) => page.getByRole('main').getByRole('listitem');
const campo = (page: Page, parada: string) => page.getByRole('textbox', { name: `Tu nombre para ${parada}` });

test('sin favoritas explica cómo añadirlas', async ({ page }) => {
  await abrir(page);
  await page.getByRole('link', { name: 'Favoritas' }).click();
  await expect(page.getByText('Aún no tienes ninguna.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Buscar una parada' }).click();
  await expect(page.getByRole('searchbox', { name: 'Buscar parada' })).toBeVisible();
});

test('se les pone nombre, se conserva al recargar y al borrarlo vuelve el oficial', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO] });
  const cambiar = page.getByRole('button', { name: 'Editar' });
  await cambiar.click();
  await campo(page, 'Senra nº 14').fill('Casa');
  await campo(page, 'Hospital Clínico').fill('  Prácticas ');
  await campo(page, 'Hospital Clínico').press('Enter');
  await expect(cambiar).toBeFocused();
  await page.reload();
  await expect(filas(page).first().getByRole('link')).toHaveAccessibleName('Casa, Senra nº 14: Línea 10, Puerto de Conxo, 5 minutos, en directo');
  await expect(filas(page).nth(1)).toContainText('Prácticas');
  await expect(filas(page).nth(1)).toContainText('Hospital Clínico');

  await cambiar.click();
  await campo(page, 'Senra nº 14').fill('');
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(filas(page).first().getByRole('link')).toHaveAccessibleName(/^Senra nº 14:/);
});

test('la parada abierta lleva el nombre propio y también el oficial, y vuelve a Favoritas', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA], nombres: { [SENRA]: 'Casa' } });
  await filas(page).first().getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Casa' })).toBeVisible();
  await expect(page.getByText('Parada 000599 · Senra nº 14')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Favoritas' })).toHaveAttribute('aria-current', 'page');

  // Sin la estrella sale el oficial. Si ha sido sin querer, al volver a tocarla regresa el nombre.
  const estrella = page.getByRole('button', { name: 'Favorita' });
  await estrella.click();
  await expect(page.getByRole('heading', { name: 'Senra nº 14' })).toBeVisible();
  await estrella.click();
  await expect(page.getByRole('heading', { name: 'Casa' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page).toHaveURL('/#/favoritas');
  await expect(filas(page)).toHaveCount(1);
});

test('se ordenan y se quitan al editar, y se puede deshacer', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO] });
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByRole('button', { name: 'Subir Senra nº 14' })).toBeDisabled();
  await page.getByRole('button', { name: 'Subir Hospital Clínico' }).click();
  const estrella = page.getByRole('button', { name: 'Senra nº 14, favorita' });
  await estrella.click();
  await expect(campo(page, 'Senra nº 14')).toBeDisabled();
  await estrella.click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await page.reload();
  await expect(filas(page)).toHaveCount(2);
  await expect(filas(page).first().getByRole('link')).toHaveAccessibleName(/^Hospital Clínico:/);

  await page.getByRole('button', { name: 'Editar' }).click();
  for (const parada of ['Senra nº 14', 'Hospital Clínico']) await page.getByRole('button', { name: `${parada}, favorita` }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByText('Aún no tienes ninguna.')).toBeVisible();
});

test('se les pone un icono, se conserva al recargar y se puede quitar', async ({ page }) => {
  await abrir(page, '/#/favoritas', { favoritas: [SENRA, CLINICO] });
  const editar = page.getByRole('button', { name: 'Editar' });
  const icono = (cual: string) => page.getByRole('button', { name: `Icono de Senra nº 14 en el mapa: ${cual}` });
  await editar.click();
  await icono('Sin icono').click();
  await page.getByRole('group', { name: 'Elige un icono para Senra nº 14' }).getByRole('button', { name: 'Casa' }).click();
  await expect(icono('Casa')).toBeFocused();
  await expect(page.getByRole('group', { name: /^Elige un icono/ })).toHaveCount(0);

  await page.reload();
  await editar.click();
  await expect(page.getByRole('button', { name: 'Icono de Hospital Clínico en el mapa: Sin icono' })).toBeVisible();
  await icono('Casa').click();
  await expect(page.getByRole('button', { name: 'Casa', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Sin icono', exact: true }).click();
  await expect(icono('Sin icono')).toBeVisible();
});

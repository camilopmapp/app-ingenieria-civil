import { expect, test } from '@playwright/test';

const MODULOS: [string, RegExp][] = [
  ['vigas', /Vigas/],
  ['columnas', /Columnas/],
  ['losas', /Losas en una dirección/],
  ['zapatas', /Zapatas aisladas/],
  ['portico2d', /Pórticos/],
  ['espectro', /Espectro sísmico/],
];

for (const [id, titulo] of MODULOS) {
  test(`módulo ${id}: calcula con los datos por defecto y muestra verificaciones`, async ({ page }) => {
    await page.goto(`./#/m/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Verificaciones' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('NaN');
    await expect(page.getByText('Advertencia legal.').first()).toBeVisible();
  });
}

test('losas: un espesor insuficiente se marca en rojo', async ({ page }) => {
  await page.goto('./#/m/losas');
  const h = page.getByLabel('Espesor total h');
  await h.fill('150');
  await h.blur();
  await expect(page.locator('.verificaciones li.no-cumple').first()).toBeVisible();
});

test('espectro: cambiar de municipio actualiza Aa', async ({ page }) => {
  await page.goto('./#/m/espectro');
  await page.getByLabel('Departamento').selectOption('Valle del Cauca');
  await page.getByLabel('Municipio').selectOption({ label: 'Cali (Aa 0.25, Av 0.25)' });
  // Perfil D: Fa(Aa = 0.25) = 1.3; Fv(Av = 0.25) = 1.9 (Tablas A.2.4-3 y A.2.4-4)
  await expect(page.getByRole('cell', { name: '1,3 / 1,9 / 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Memoria de cálculo' }).click();
  await expect(page.getByText('Cali (Valle del Cauca)').first()).toBeVisible();
});

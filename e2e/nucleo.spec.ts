import { expect, test } from '@playwright/test';

test('inicio, búsqueda y módulo de barras', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByText('Advertencia legal.').first()).toBeVisible();
  await page.getByLabel('Buscar módulo').fill('barras');
  await page.getByRole('link', { name: /Barras de refuerzo/ }).click();
  await expect(page.getByRole('heading', { name: 'Barras de refuerzo y materiales' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'No. 11' })).toBeVisible();
});

test('proyecto: crear, guardar cálculo y ver memoria', async ({ page }) => {
  await page.goto('./#/proyectos');
  await expect(page.getByRole('button', { name: 'Crear proyecto' })).toBeDisabled();
  await page.getByLabel('Nombre del proyecto').fill('Prueba E2E');
  await page.getByLabel('Ingeniero responsable').fill('Ing. Prueba');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByRole('heading', { name: /Prueba E2E/ }).first()).toBeVisible();
  // El proyecto activo no muestra un botón inútil de activar, sino el camino a los módulos.
  await expect(page.getByRole('link', { name: 'Ir a los módulos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar este proyecto' })).toHaveCount(0);
  await page.goto('./#/m/barras');
  await page.getByLabel('Nombre del cálculo').fill('Materiales');
  await page.getByRole('button', { name: 'Guardar en proyecto' }).click();
  await expect(page.getByText('Guardado en "Prueba E2E"')).toBeVisible();
  await page.getByRole('button', { name: 'Memoria de cálculo' }).click();
  await expect(page.getByText('Ing. Prueba').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /Memoria de cálculo/ })).toBeVisible();
});

test('funciona sin conexión después de la primera carga', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // Cargar un módulo en línea para precalentar no es necesario: el SW precachea todo.
  await context.setOffline(true);
  await page.goto('./#/m/barras');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Barras de refuerzo y materiales' })).toBeVisible();
  await context.setOffline(false);
});

import { expect, test } from '@playwright/test';

// "Demo projeyi yükle" on the empty project screen fills DEMO YAT D-42 with the invented demo data.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('boş ekrandan tek dokunuşla demo proje', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Henüz proje yok.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Proje oluştur', exact: true })).toBeVisible();

  await page.getByTestId('load-demo').click();
  await expect(page.locator('.toast')).toContainText('"DEMO YAT D-42" demo projesi yüklendi.');
  await expect(page.getByTestId('demo-loading')).toHaveCount(0);
  await expect(page.getByTestId('sel-project')).toHaveValue(/.+/);
  await expect(page.getByTestId('sel-project').locator('option:checked')).toHaveText('DEMO YAT D-42');

  await page.getByTestId('sel-location').selectOption('Zone|Z01');
  await page.getByTestId('sel-system').selectOption('Fuel Oil');
  await expect(page.getByTestId('stats')).toContainText('3Toplam spool');
  await expect(page.getByTestId('stats')).toContainText('1Bitti');

  // Upload page shows the counts and no second demo button.
  await page.getByRole('navigation').getByRole('button', { name: 'Veri Yükleme' }).click();
  await expect(page.getByTestId('project-counts')).toContainText('DEMO YAT D-42: 14 izometri · 36 spool · 12 malzeme · 108 spool malzeme satırı');
  await expect(page.getByTestId('upload-load-demo')).toHaveCount(0);
});

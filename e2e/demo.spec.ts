import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

// Walks the 5-minute demo (demo-data/DEMO.md) with the invented demo data on a phone screen,
// checks every number the demo shows and saves screenshots + a video for the presenter.

const DATA = path.resolve(import.meta.dirname, '..', 'demo-data');
const SHOTS = process.env.SHOTS_DIR ?? path.resolve(import.meta.dirname, '..', 'test-results', 'demo');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, video: 'on' });

const nav = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label });
const step = (page: Page, kind: string) => page.locator(`[data-step="${kind}"]`);
const spoolCard = (page: Page, no: string) => page.locator(`[data-spool="${no}"]`);
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function upload(page: Page, kind: string, file: string) {
  await page.getByTestId(`file-${kind}`).setInputFiles(path.join(DATA, file));
  await expect(page.getByTestId(`preview-${kind}`)).toBeVisible();
}

test('5 dakikalık demo akışı (uydurma veri)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Henüz proje yok.')).toBeVisible();
  await shot(page, '00-acilis');

  // Project
  await nav(page, 'Veri Yükleme').click();
  await page.getByLabel('Yeni proje adı').fill('DEMO YAT D-42');
  await page.getByRole('button', { name: 'Projeyi oluştur' }).click();
  await expect(page.getByTestId('project-counts')).toContainText('DEMO YAT D-42: 0 izometri');

  // Isometrics: 14 new
  await upload(page, 'isometric', '1_demo_izometri.xlsx');
  await expect(step(page, 'isometric').getByTestId('count-create')).toHaveText('14');
  await expect(step(page, 'isometric').getByTestId('count-errors')).toHaveText('0');
  await shot(page, '01-izometri-onizleme');
  await step(page, 'isometric').getByTestId('commit').click();
  await expect(step(page, 'isometric').getByTestId('result-isometric')).toContainText('14 kayıt kaydedildi');

  // Spools: 36 new, 2 deliberate errors
  await upload(page, 'spool', '2_demo_spool.xlsx');
  const sp = step(page, 'spool');
  await expect(sp.getByTestId('count-create')).toHaveText('36');
  await expect(sp.getByTestId('count-errors')).toHaveText('2');
  await expect(sp.getByTestId('issues')).toContainText('rev C kayıtlı değil');
  await expect(sp.getByTestId('issues')).toContainText('"yarım" tanınmadı');
  await shot(page, '02-spool-onizleme-hatalar');
  await sp.getByTestId('commit').click();
  await expect(sp.getByTestId('result-spool')).toContainText('36 kayıt kaydedildi');

  // Materials
  await upload(page, 'material', '3_demo_toplam_malzeme.xlsx');
  await expect(step(page, 'material').getByTestId('count-create')).toHaveText('12');
  await step(page, 'material').getByTestId('commit').click();
  await expect(step(page, 'material').getByTestId('result-material')).toBeVisible();
  await upload(page, 'spoolMaterial', '4_demo_spool_malzeme.xlsx');
  await expect(step(page, 'spoolMaterial').getByTestId('count-create')).toHaveText('108');
  await expect(step(page, 'spoolMaterial').getByTestId('count-errors')).toHaveText('0');
  await step(page, 'spoolMaterial').getByTestId('commit').click();
  await expect(page.getByTestId('project-counts')).toContainText('14 izometri · 36 spool · 12 malzeme · 108 spool malzeme satırı');

  // Production: Zone Z01 → Fuel Oil
  await nav(page, 'Üretim').click();
  const locOptions = await page.getByTestId('sel-location').locator('option').allTextContents();
  expect(locOptions).toEqual(['— Zone / Block seçin —', 'Zone Z01', 'Zone Z02', 'Block B05']);
  await page.getByTestId('sel-location').selectOption('Zone|Z01');
  await page.getByTestId('sel-system').selectOption('Fuel Oil');
  const stats = page.getByTestId('stats');
  await expect(stats).toContainText('3Toplam spool');
  await expect(stats).toContainText('1Bitti');
  await expect(stats).toContainText('1Devam Ediyor');
  await shot(page, '03-uretim-once');

  await spoolCard(page, 'FO-201-001-SP02').getByRole('button', { name: 'Bitti' }).click();
  await spoolCard(page, 'FO-201-001-SP03').getByRole('button', { name: 'Bitti' }).click();
  await expect(stats).toContainText('3Bitti');
  await expect(page.getByTestId('overall-pct')).toHaveText('%100');
  await shot(page, '04-uretim-sonra');

  await page.getByRole('tab', { name: /ISO/ }).click();
  // Rev A is finished; rev B is a separate record without spools.
  await expect(page.locator('[data-iso="FO-201-001"]').filter({ hasText: '%100' })).toHaveCount(1);
  await shot(page, '05-iso');

  // Block B05 / Fresh Water: an isometric without spools
  await page.getByTestId('sel-location').selectOption('Block|B05');
  await page.getByTestId('sel-system').selectOption('Fresh Water');
  await expect(page.locator('[data-iso="FW-299-001"]')).toContainText('Spool Tanımlanmamış');

  // Materials: FO-201-001 SP01..SP03 finished → 3.4 + 3.7 + 2.2 = 9.3 m pipe used
  await nav(page, 'Malzeme').click();
  const pipe = page.locator('[data-material="PIPE-DN50-CS"]');
  await expect(pipe.locator('[data-col="used"]')).toHaveText('9,3');
  await expect(pipe.locator('[data-col="remaining"]')).toHaveText('23,4');
  await expect(pipe.locator('[data-col="shortage"]')).toHaveText('7');
  await expect(page.getByTestId('pipe-weight')).toBeVisible();
  await shot(page, '06-malzeme');

  // Reports + engineer view
  await nav(page, 'Raporlar').click();
  await shot(page, '07-raporlar');
  await nav(page, 'Hesap').click();
  await page.getByTestId('local-role').selectOption('engineer');
  await expect(nav(page, 'Veri Yükleme')).toHaveCount(0);
  await expect(nav(page, 'Raporlar')).toHaveCount(0);
  await nav(page, 'Üretim').click();
  await shot(page, '08-muhendis-gorunumu');
});

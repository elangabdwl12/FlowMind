import { expect, test, type Page } from '@playwright/test';
import { loginViaUi } from './helpers.js';

const canvasStep = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name });
const saved = (page: Page) => expect(page.locator('[data-save-state="saved"]')).toBeVisible();

/** Setelah langkah ditambah, kanvas bergeser pelan agar semuanya terlihat. Menarik baru aman setelah itu selesai. */
async function canvasSettled(page: Page) {
  const viewport = page.locator('.react-flow__viewport');
  let last = '';
  await expect
    .poll(
      async () => {
        const before = last;
        last = (await viewport.getAttribute('style')) ?? '';
        return last === before;
      },
      { intervals: [300] },
    )
    .toBe(true);
}

async function createBlank(page: Page, name: string) {
  await loginViaUi(page, 'dewi@harbor.test');
  await page.getByRole('button', { name: 'New workflow' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Blank workflow').click();
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/builder$/);
  await expect(canvasStep(page, 'Manual start')).toBeVisible();
}

test.use({ viewport: { width: 1440, height: 900 } });

test('menyusun workflow dari nol, menyambungkan dengan menarik, lalu mengujinya di kanvas', async ({ page }) => {
  const name = `Builder ${Date.now()}`;
  await createBlank(page, name);
  const palette = page.getByRole('region', { name: 'Add a step' });
  const panel = page.getByRole('complementary', { name: 'Details' });

  // Klik palet: langkah tersambung setelah yang terpilih, dan pilihan datanya datang dari langkah AI.
  await palette.getByRole('button', { name: 'AI classify' }).click();
  await palette.getByRole('button', { name: 'Condition' }).click();
  await panel.getByLabel('Field to check').selectOption('urgency');
  await panel.getByLabel('Value').fill('high');
  await palette.getByRole('button', { name: 'Discord message' }).click();
  await panel.getByLabel('Message').fill('Urgent: {{summary}}');

  // Seret dari palet ke kanvas: belum tersambung, lalu ditarik dari titik "Tidak".
  const canvas = page.locator('.react-flow__pane');
  await canvasSettled(page);
  const box = (await canvas.boundingBox())!;
  await palette
    .getByRole('button', { name: 'In-app notification' })
    .dragTo(canvas, { targetPosition: { x: box.width - 110, y: box.height - 80 } });
  const notify = canvasStep(page, 'In-app notification');
  await expect(notify.getByRole('img', { name: 'This step is not connected, so it will not run' })).toBeVisible();
  await canvasStep(page, 'Condition')
    .locator('.react-flow__handle[data-handleid="no"]')
    .dragTo(notify.locator('.react-flow__handle.target'));
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  await expect(notify.getByRole('img', { name: /not connected/ })).toHaveCount(0);

  // Hapus lewat keyboard lalu urungkan.
  await notify.click();
  await page.keyboard.press('Delete');
  await expect(notify).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(notify).toBeVisible();

  await saved(page);
  await page.getByRole('button', { name: 'Test workflow' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start run' }).click();
  await expect(page.locator('[data-run-status="SUCCEEDED"]')).toBeVisible({ timeout: 20_000 });
  await expect(canvasStep(page, 'Discord message').locator('[data-state="done"]')).toBeVisible();
  await expect(notify.locator('[data-state="skipped"]')).toBeVisible();

  // Pindah ke halaman workflow lalu kembali lewat tombol: datanya masih di cache, Builder tetap terbuka.
  await page.getByRole('link', { name: `Back to ${name}` }).click();
  await page.getByRole('link', { name: 'Open builder' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);

  // Tersimpan: setelah dimuat ulang susunannya sama.
  await page.reload();
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
});

test('dua orang mengedit bersamaan: yang kedua diberi tahu, tidak menimpa', async ({ page, context }) => {
  await createBlank(page, `Conflict ${Date.now()}`);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(canvasStep(other, 'Manual start')).toBeVisible();

  await page.getByRole('button', { name: 'AI summarize' }).click();
  await expect(canvasStep(page, 'AI summarize')).toBeVisible();
  await saved(page);

  await other.getByRole('button', { name: 'AI extract' }).click();
  await other.getByRole('button', { name: 'Load their version' }).click();
  await expect(canvasStep(other, 'AI summarize')).toBeVisible();
  await expect(canvasStep(other, 'AI extract')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

test.describe('14 · Installable and playable offline', () => {
  test('the manifest is complete, and menu and ranking open without network', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    for (const icon of manifest.icons) expect((await page.request.get(`/${icon.src}`)).ok()).toBe(true);
    // Files are stored in the background: wait until the listed ones are all there.
    await page.waitForFunction(async () => {
      const listed = /const FILES = (\[.*?\]);/.exec(await (await fetch('/sw.js')).text());
      const total = (JSON.parse(listed![1]!) as string[]).length;
      const name = (await caches.keys()).find((key) => key.startsWith('batalha-naval-'));
      return !!name && (await (await caches.open(name)).keys()).length >= total + 1;
    }, undefined, { timeout: 60_000 });

    // Closing the last tab must not remove the worker: the next launch may be offline.
    await context.setOffline(true);
    await page.close({ runBeforeUnload: true });
    page = await context.newPage();
    await page.waitForTimeout(1000);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    await page.getByRole('button', { name: 'Ranking' }).click();
    // The backend is MSW, inside the same worker: it keeps answering.
    await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible({ timeout: 15_000 });
  });
});

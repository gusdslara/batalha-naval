import { expect, test, type Page } from '@playwright/test';

/** Files are stored in the background: waits until the listed ones are all there. */
async function stored(page: Page) {
  const missing = () => page.evaluate(async () => {
    const listed = /const FILES = (\[.*?\]);/.exec(await (await fetch('/sw.js')).text());
    const files = JSON.parse(listed![1]!) as string[];
    const name = (await caches.keys()).find((key) => key.startsWith('batalha-naval-'));
    if (!name) return files.length;
    const cache = await caches.open(name);
    const found = await Promise.all(files.map((file) => cache.match(`/${file}`)));
    return found.filter((copy) => !copy).length;
  });
  await expect.poll(missing, { timeout: 60_000 }).toBe(0);
}

test.describe('14 · Installable and playable offline', () => {
  test('the manifest is complete, and menu and ranking open without network', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    for (const icon of manifest.icons) expect((await page.request.get(`/${icon.src}`)).ok()).toBe(true);
    await stored(page);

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

  test('a network that does not answer opens the stored game instead of an empty page', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    await stored(page);
    // Connected, and nothing ever comes back: what the worker asks of the network is never answered.
    await context.route('**/*', (route) => (route.request().serviceWorker() ? undefined : route.fallback()));
    let asked = 0;
    context.on('request', (request) => (asked += request.serviceWorker() ? 1 : 0));
    await page.goto('/', { waitUntil: 'commit', timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    expect(asked, 'the worker did try the network').toBeGreaterThan(0);
  });
});

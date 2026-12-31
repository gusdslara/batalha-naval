import { expect, test, type Page } from '@playwright/test';

/** The opening screen: what the player sees from the first moment until the menu stands. */
const splash = (page: Page) => page.locator('#splash');
const menu = (page: Page) => page.getByRole('button', { name: 'Quick Battle' });

test.describe('24 · The opening screen', () => {
  test('is there before any script or stylesheet, and tells what is missing', async ({ page }) => {
    let send = () => {};
    const held = new Promise<void>((resolve) => (send = resolve));
    await page.route(/\/assets\/.*\.(js|css)$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(splash(page).getByRole('img', { name: 'Arrr!' })).toBeVisible();
    await expect(splash(page).getByRole('status')).toHaveText('Preparing the ship…');
    const painted = await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
    expect(await painted.jsonValue(), 'nothing holds back the first picture').toBe(true);
    await expect(menu(page)).toHaveCount(0);

    // The bar only moves forward.
    await page.evaluate(() => {
      const seen: number[] = [];
      (window as unknown as { __bar: number[] }).__bar = seen;
      const bar = document.querySelector('#splash [role="progressbar"]')!;
      new MutationObserver(() => seen.push(Number(bar.getAttribute('aria-valuenow')))).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
    });
    send();
    await expect(menu(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    const seen = await page.evaluate(() => (window as unknown as { __bar: number[] }).__bar);
    expect(seen.length).toBeGreaterThan(4);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    await menu(page).click({ trial: true }); // nothing lies over the menu any more
  });

  test('a file that does not arrive is reported, and another try opens the game', async ({ page }) => {
    await page.route(/\/assets\/index-.*\.js$/, (route) => route.abort());
    await page.goto('/');
    await expect(splash(page).getByRole('alert')).toContainText('could not be opened');
    const again = splash(page).getByRole('button', { name: 'Try again' });
    await expect(again).toBeFocused();
    await page.unrouteAll();
    await again.click();
    await expect(menu(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
  });

  test('a stylesheet that does not arrive is reported too', async ({ page }) => {
    await page.route(/\/assets\/index-.*\.css$/, (route) => route.abort());
    await page.goto('/');
    await expect(splash(page).getByRole('alert')).toContainText('could not be opened');
  });

  test('a slow connection is told apart from a failure', async ({ page }) => {
    await page.clock.install();
    let send = () => {};
    const held = new Promise<void>((resolve) => (send = resolve));
    await page.route(/\/assets\/index-.*\.js$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(splash(page).getByRole('status')).toHaveText('Preparing the ship…');
    await page.waitForTimeout(500);
    await page.clock.runFor(13_000);
    await expect(splash(page).getByRole('status')).toContainText('connection is slow');
    await expect(splash(page).getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.clock.resume();
    send();
    await expect(menu(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
  });

  test('the menu opens although the backend never starts', async ({ page }) => {
    // The install of the worker hangs, as on a connection that drops: this used to leave an empty blue page.
    await page.addInitScript(() => {
      navigator.serviceWorker.register = () => new Promise(() => {});
    });
    await page.goto('/');
    await expect(menu(page)).toBeVisible();
    await menu(page).click();
    await expect(page.getByTestId('hud-score')).toBeVisible({ timeout: 60_000 });
  });

  test('a forced refresh opens the page once', async ({ page }) => {
    await page.goto('/');
    await expect(menu(page)).toBeVisible();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    let opened = 0;
    page.on('framenavigated', () => (opened += 1));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.reload', { ignoreCache: true });
    await page.waitForEvent('domcontentloaded');
    await expect(menu(page)).toBeVisible();
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible();
    expect(opened).toBe(1);
  });

  test('speaks the language of the player', async ({ browser, baseURL }) => {
    for (const [locale, words] of [['pt-BR', 'Preparando o navio…'], ['fr-FR', 'Préparation du navire…'], ['es-ES', 'Preparando el barco…'], ['de-DE', 'Preparando o navio…']] as const) {
      const context = await browser.newContext({ baseURL, locale });
      const page = await context.newPage();
      await page.route(/\/assets\/.*\.js$/, () => {}); // never answered
      await page.goto('/', { waitUntil: 'commit' });
      await expect(splash(page).getByRole('status')).toHaveText(words);
      await context.close();
    }
  });

  test('shows the captain of the game: a still first, then the film', async ({ browser, baseURL }) => {
    for (const [width, height, cut] of [[390, 844, 'tall'], [1280, 720, 'wide']] as const) {
      const context = await browser.newContext({ baseURL, viewport: { width, height } });
      const page = await context.newPage();
      await page.route(/\/assets\/.*\.js$/, () => {});
      await page.goto('/', { waitUntil: 'commit' });
      const pictures = splash(page).locator('.film img');
      await expect(pictures).toHaveCount(2);
      const shown = () => pictures.evaluateAll((all) => all.map((img) => { const i = img as HTMLImageElement; return i.naturalWidth > 0 && getComputedStyle(i).visibility === 'visible' ? i.currentSrc.split('/').pop()!.replace(/-.*\./, '.') : ''; }));
      await expect.poll(shown).toEqual([`${cut}.webp`, `${cut}.avif`]);
      await context.close();
    }
  });

  test('stands still for who asked for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const films: string[] = [];
    page.on('request', (request) => { if (/\.avif$/.test(request.url())) films.push(request.url()); });
    await page.route(/\/assets\/.*\.js$/, () => {});
    await page.goto('/', { waitUntil: 'commit' });
    await expect.poll(() => splash(page).locator('.film img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).naturalWidth > 0))).toEqual([true]);
    await page.waitForTimeout(300);
    expect(films).toEqual([]);
  });

  test('fits every screen', async ({ page }) => {
    await page.route(/\/assets\/.*\.js$/, () => {});
    await page.goto('/', { waitUntil: 'commit' });
    await page.evaluate(() => (window as unknown as { __splash: { fail: () => void } }).__splash.fail());
    for (const [width, height] of [[280, 653], [320, 480], [390, 844], [480, 320], [844, 390], [820, 1180], [1920, 1080], [2100, 900]] as const) {
      await page.setViewportSize({ width, height });
      for (const part of ['.sign', '.plate', 'p', 'button']) {
        const box = (await splash(page).locator(part).boundingBox())!;
        expect(box.x, `${part} at ${width}x${height}`).toBeGreaterThanOrEqual(0);
        expect(box.y, `${part} at ${width}x${height}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${part} at ${width}x${height}`).toBeLessThanOrEqual(width);
        expect(box.y + box.height, `${part} at ${width}x${height}`).toBeLessThanOrEqual(height);
      }
      // The words stay on their board, and the sign does not cover the captain: his hat begins a third of the way down.
      const words = await splash(page).locator('p').evaluate((p) => p.scrollHeight - p.clientHeight);
      expect(words, `words at ${width}x${height}`).toBeLessThanOrEqual(0);
      const sign = (await splash(page).locator('.sign').boundingBox())!;
      if (width < height) expect(sign.y + sign.height, `sign at ${width}x${height}`).toBeLessThan(height * 0.36);
    }
  });
});

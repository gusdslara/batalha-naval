import { expect, test, type Page } from '@playwright/test';
import { openApp } from './support/game';

/**
 * No picture is downloaded for a match: its ships and islands are modelled by WebAssembly in workers.
 * Workers that stop answering (low memory) are therefore the failure to survive.
 */
async function breakKiln(page: Page, slowReplies = false) {
  await page.addInitScript((slow) => {
    const flags = window as unknown as { __kilnBroken: boolean };
    flags.__kilnBroken = true;
    let jobs = 0;
    const original = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      // The first jobs are the surface of the clay, which the menu needs; then every new piece fails.
      if (flags.__kilnBroken && ++jobs > 6) throw new Error('The kiln is cold (test)');
      // A piece that was already in the kiln comes out long after another one has failed.
      if (slow && jobs > 3) return void setTimeout(() => Reflect.apply(original, this, args), 4000);
      return Reflect.apply(original, this, args);
    } as typeof original;
  }, slowReplies);
}
const mendKiln = (page: Page) => page.evaluate(() => void ((window as unknown as { __kilnBroken: boolean }).__kilnBroken = false));

test.describe('2 · Modelling the clay, failure and retry', () => {
  test('reports a failure, shows progress and recovers with Try again', async ({ page }) => {
    await breakKiln(page);
    await openApp(page);
    await page.getByRole('button', { name: 'Quick Battle' }).click();
    await expect(page.getByRole('alert')).toContainText('could not be made ready');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
    // Still broken: the loading screen and then the error come back.
    const secondFailure = page.waitForEvent('console', (message) => message.text().startsWith('Asset loading failed'));
    await page.getByRole('button', { name: 'Try again' }).click();
    await secondFailure;
    await expect(page.getByRole('alert')).toBeVisible();

    await mendKiln(page);
    // Watched from inside the page: on a fast machine the bar is gone before a test could look twice.
    await page.evaluate(() => {
      const seen: number[] = [];
      (window as unknown as { __progress: number[] }).__progress = seen;
      new MutationObserver(() => {
        const bar = document.querySelector('[role="progressbar"]');
        if (bar) seen.push(Number(bar.getAttribute('aria-valuenow')));
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-valuenow'] });
    });
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    const progress = await page.evaluate(() => (window as unknown as { __progress: number[] }).__progress);
    expect(progress.filter((p) => p > 0 && p < 100).length, 'the bar moves while the clay is modelled').toBeGreaterThan(2);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    await expect(page.getByTestId('hud-score')).toHaveText('0');
    await expect(page.locator('canvas[data-backend]')).toHaveCount(1);
  });

  test('a failure can be abandoned back to the menu', async ({ page }) => {
    await breakKiln(page);
    await openApp(page);
    await page.getByRole('button', { name: 'Quick Battle' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
  });

  test('a piece that comes out late does not hide the failure', async ({ page }) => {
    await breakKiln(page, true);
    await openApp(page);
    await page.getByRole('button', { name: 'Quick Battle' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.waitForTimeout(5000);
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('a match downloads no pictures of ships or islands', async ({ page }) => {
    const pictures: string[] = [];
    page.on('request', (request) => {
      if (/(ship|tile|sheet)[^/]*\.(png|webp|avif|jpe?g|svg|xml|json)/.test(request.url())) pictures.push(request.url());
    });
    await openApp(page);
    await page.getByRole('button', { name: 'Quick Battle' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    expect(pictures).toEqual([]);
  });
});

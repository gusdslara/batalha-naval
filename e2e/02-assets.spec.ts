import { expect, test, type Page } from '@playwright/test';
import { openApp } from './support/game';

/**
 * No picture is downloaded for a match: its ships and islands are cut from felt on 2D canvases. A device
 * that cannot give out another canvas (low memory) is therefore the failure to survive.
 */
async function breakFelt(page: Page) {
  await page.addInitScript(() => {
    const flags = window as unknown as { __feltBroken: boolean };
    flags.__feltBroken = true;
    let seaShown = false;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      // The menu's own skins are cut before the sea appears; from then on every new piece fails.
      seaShown ||= document.querySelector('canvas') !== null;
      if (flags.__feltBroken && type === '2d' && seaShown) throw new Error('No canvas left (test)');
      return Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
}
const mendFelt = (page: Page) => page.evaluate(() => void ((window as unknown as { __feltBroken: boolean }).__feltBroken = false));

test.describe('2 · Preparing the felt, failure and retry', () => {
  test('reports a failure, shows progress and recovers with Try again', async ({ page }) => {
    await breakFelt(page);
    await openApp(page);
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('alert')).toContainText('could not be made ready');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
    // Still broken: the loading screen and then the error come back.
    const secondFailure = page.waitForEvent('console', (message) => message.text().startsWith('Asset loading failed'));
    await page.getByRole('button', { name: 'Try again' }).click();
    await secondFailure;
    await expect(page.getByRole('alert')).toBeVisible();

    await mendFelt(page);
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
    expect(progress.filter((p) => p > 0 && p < 100).length, 'the bar moves while the felt is cut').toBeGreaterThan(2);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    await expect(page.getByTestId('hud-score')).toHaveText('0');
    await expect(page.locator('canvas')).toHaveCount(1);
  });

  test('a failure can be abandoned back to the menu', async ({ page }) => {
    await breakFelt(page);
    await openApp(page);
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  test('a match downloads no pictures of ships or islands', async ({ page }) => {
    const pictures: string[] = [];
    page.on('request', (request) => {
      if (/(ship|tile|sheet)[^/]*\.(png|webp|avif|jpe?g|svg|xml|json)/.test(request.url())) pictures.push(request.url());
    });
    await openApp(page);
    await page.getByRole('button', { name: 'Play' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    expect(pictures).toEqual([]);
  });
});

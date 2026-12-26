import { expect, test } from '@playwright/test';
import { advance, openApp, sinkIdle, startMatch, waitForResult } from './support/game';

/** Visual regression baselines (versioned under e2e/visual.spec.ts-snapshots). */
test.describe('Visual regression', () => {
  test.use({ reducedMotion: 'reduce' }); // freezes the stop-motion boil so frames are deterministic

  test('main menu', async ({ page }) => {
    await openApp(page, { seed: 1 });
    await page.waitForTimeout(4000); // all islands of the backdrop are modelled and the scene has faded in
    await expect(page).toHaveScreenshot('menu.png', { animations: 'disabled' });
  });

  test('arena in a stable state', async ({ page }) => {
    await openApp(page, { seed: 21, sessionTimeSec: 120, spawnIntervalSec: 2 });
    await startMatch(page);
    await advance(page, 4000);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot('arena.png', { animations: 'disabled' });
  });

  test('result screen', async ({ page }) => {
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1 });
    await startMatch(page);
    await sinkIdle(page);
    await waitForResult(page);
    await expect(page.getByTestId('record-status')).toContainText('Saved');
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('result.png', { animations: 'disabled' });
  });
});

import { expect, test } from '@playwright/test';
import { openApp } from './support/game';

test.describe('2 · Asset loading, failure and retry', () => {
  test('shows progress, reports a failure and recovers with Try again', async ({ page, context }) => {
    let mode: 'fail' | 'slow' = 'fail';
    await context.route(/ships_miscellaneous_sheet.*\.png$/, async (route) => {
      if (mode === 'fail') return route.abort('connectionreset');
      await new Promise((r) => setTimeout(r, 700));
      return route.continue();
    });

    await openApp(page);
    await page.getByRole('button', { name: 'Play' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('could not be loaded');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();

    mode = 'slow';
    await page.getByRole('button', { name: 'Try again' }).click();
    const progress = page.getByRole('progressbar', { name: 'Loading match assets' });
    await expect(progress).toBeVisible();
    await expect(page.getByText(/Loading ships and islands… \d+%/)).toBeVisible();

    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    await expect(page.getByTestId('hud-score')).toHaveText('0');
    await expect(page.locator('canvas')).toHaveCount(1);
  });

  test('a failure can be abandoned back to the menu', async ({ page, context }) => {
    await context.route(/tiles_sheet.*\.png$/, (route) => route.abort('failed'));
    await openApp(page);
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  });
});

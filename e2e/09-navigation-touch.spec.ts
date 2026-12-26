import { expect, test } from '@playwright/test';
import { advance, closeLog, collectConsoleErrors, openApp, openLog, pointHelm, press, release, releaseHelm, sinkIdle, startMatch, state, waitForResult } from './support/game';

test.describe('9 · Abandoning, repeated navigation and touch controls', () => {
  test('leaving or refreshing mid-match never records it', async ({ page }) => {
    await openApp(page, { seed: 6, sessionTimeSec: 60, spawnIntervalSec: 2 });
    await startMatch(page);
    await advance(page, 5000);
    await page.getByRole('button', { name: 'Pause game' }).click();
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await dialog.getByRole('button', { name: 'Main Menu' }).click();
    await dialog.getByRole('button', { name: 'Leave' }).click();
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();

    await startMatch(page);
    await advance(page, 3000);
    await page.reload(); // refresh during combat abandons the match
    await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    await expect(page.getByTestId('last-voyage')).toHaveCount(0);

    await openLog(page, 'Match History');
    await expect(page.getByText('No completed matches yet. Set sail!')).toBeVisible();
    const outbox = await page.evaluate(() => localStorage.getItem('pirate-battle:outbox:v1'));
    expect(outbox === null || JSON.parse(outbox).entries.length === 0).toBe(true);
  });

  test('repeated navigation keeps a single canvas and a clean console', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 6 });
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Options' }).click();
      await page.getByRole('button', { name: 'Back' }).click();
      await openLog(page, 'Ranking');
      await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible();
      await closeLog(page);
      await startMatch(page);
      await advance(page, 1000);
      await expect(page.locator('canvas[data-backend]')).toHaveCount(1);
      await page.getByRole('button', { name: 'Pause game' }).click();
      await page.getByRole('button', { name: 'Restart' }).click();
      await page.waitForFunction(() => (window.__PIRATE_BATTLE_TEST__?.getState()?.tick ?? 99) < 30);
      await expect(page.locator('canvas[data-backend]')).toHaveCount(1);
      await page.getByRole('button', { name: 'Pause game' }).click();
      await page.getByRole('button', { name: 'Main Menu' }).click();
      await page.getByRole('button', { name: 'Leave' }).click();
      await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('the stick sails where it points while other fingers fire', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch device only');
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 6, sessionTimeSec: 60, spawnIntervalSec: 10 });
    await startMatch(page);
    await expect(page.getByTestId('touch-controls')).toBeVisible();

    const before = await state(page);
    await pointHelm(page, 0); // right on the screen; the ship starts pointing up
    await press(page, 'KeyQ');
    await press(page, 'Space');
    await advance(page, 1200);
    const during = await state(page);
    expect(during.player.speed).toBeGreaterThan(0);
    expect(Math.abs(during.player.heading)).toBeLessThan(0.05);
    expect(during.player.x).toBeGreaterThan(before.player.x + 20);
    expect(during.player.cooldowns.left).toBeGreaterThan(0);
    expect(during.player.cooldowns.front).toBeGreaterThan(0);

    // Lifting the cannon fingers leaves the first one at the helm.
    await release(page, 'KeyQ');
    await release(page, 'Space');
    await pointHelm(page, Math.PI / 2); // down on the screen
    await advance(page, 1200);
    expect((await state(page)).player.heading).toBeCloseTo(Math.PI / 2, 1);

    await releaseHelm(page);
    await advance(page, 100);
    const released = await state(page);
    await advance(page, 500);
    const later = await state(page);
    expect(later.player.heading).toBe(released.player.heading); // nothing stays pressed
    expect(later.player.speed).toBeLessThan(released.player.speed);
    expect(errors).toEqual([]);
  });

  test('a short pull turns the ship without sailing', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch device only');
    await openApp(page, { seed: 6, sessionTimeSec: 60, spawnIntervalSec: 10 });
    await startMatch(page);
    const before = await state(page);
    await pointHelm(page, 0, 0.32);
    await advance(page, 2000);
    const after = await state(page);
    expect(Math.abs(after.player.heading)).toBeLessThan(0.05);
    expect([after.player.x, after.player.y]).toEqual([before.player.x, before.player.y]);
    await releaseHelm(page);
  });

  test('pausing, resuming and ending a match with fingers on the controls raises no error', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch device only');
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1 });
    await startMatch(page);
    await pointHelm(page, -Math.PI / 2);
    await press(page, 'Space');
    await advance(page, 300);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toBeVisible();
    await releaseHelm(page);
    await release(page, 'Space');
    await dialog.getByRole('button', { name: 'Resume' }).tap();
    await expect(dialog).toBeHidden();
    await advance(page, 500);
    expect((await state(page)).player.speed).toBe(0); // the finger from before the pause is forgotten
    await sinkIdle(page);
    await waitForResult(page);
    expect(errors).toEqual([]);
  });
});

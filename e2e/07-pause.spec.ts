import { expect, test, type Page } from '@playwright/test';
import { advance, openApp, pauseGame, startMatch, state, tap } from './support/game';

/** Real-time variant: the clock runs on requestAnimationFrame like in normal play. */
async function useRealClock(page: Page) {
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(false));
}

test.describe('7 · Pause, focus loss and resume without time drift', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, { seed: 4, sessionTimeSec: 120, spawnIntervalSec: 10 });
    await startMatch(page);
    await advance(page, 500);
  });

  test('manual pause freezes timer, movement and cooldowns; resume needs an action', async ({ page }) => {
    await tap(page, 'Space');
    await useRealClock(page);
    await pauseGame(page);
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Resume' })).toBeFocused();
    const paused = await state(page);
    expect(paused.phase).toBe('paused');

    // Hold forward + fire while paused: nothing may happen, now or after resuming.
    // (On touch devices the controls sit behind the modal backdrop, so only keys can be tried.)
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(1500);
    const still = await state(page);
    expect(still.tick).toBe(paused.tick);
    expect(still.remainingMs).toBe(paused.remainingMs);
    expect(still.player).toEqual(paused.player);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyQ');
    const sec = Math.ceil(paused.remainingMs / 1000);
    await expect(page.getByTestId('hud-time')).toHaveText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);

    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
    await dialog.getByRole('button', { name: 'Resume' }).click();
    await expect(dialog).toBeHidden();
    const resumed = await state(page);
    expect(resumed.phase).toBe('running');
    // Nothing from the paused period is replayed: same tick, same pose, no queued broadside.
    expect(resumed.tick).toBe(paused.tick);
    expect(resumed.player).toEqual(paused.player);
    await advance(page, 500);
    const after = await state(page);
    expect(after.elapsedMs - paused.elapsedMs).toBeCloseTo(500, -1);
    expect(after.projectiles.filter((p) => p.weapon === 'left')).toHaveLength(0);
    expect(after.player.speed).toBe(0); // W held during the pause did not stick
  });

  test('losing window focus pauses automatically and P resumes', async ({ page, isMobile }) => {
    await useRealClock(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toContainText('window lost focus');
    const paused = await state(page);
    await page.waitForTimeout(1000);
    expect((await state(page)).remainingMs).toBe(paused.remainingMs);
    if (isMobile) await dialog.getByRole('button', { name: 'Resume' }).tap();
    else await page.keyboard.press('KeyP');
    await expect(dialog).toBeHidden();
    expect((await state(page)).phase).toBe('running');
  });

  test('hiding the tab pauses automatically and Escape resumes', async ({ page, isMobile }) => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toContainText('tab was hidden');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    });
    const paused = await state(page);
    if (isMobile) await dialog.getByRole('button', { name: 'Resume' }).tap();
    else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect((await state(page)).phase).toBe('running');
    await advance(page, 1000);
    expect((await state(page)).elapsedMs - paused.elapsedMs).toBeCloseTo(1000, -2);
  });
});

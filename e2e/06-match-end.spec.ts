import { expect, test } from '@playwright/test';
import { advance, openApp, playWithBot, sinkIdle, startMatch, state, waitForResult } from './support/game';

test.describe('6 · Match end by time and by destruction, freeze and clean restart', () => {
  test('ends when time is up and stops the simulation', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a 60 s scripted match is played through the keyboard; touch steering/firing is covered by flows 3, 4 and 9');
    test.setTimeout(300_000);
    await openApp(page, { seed: 2, sessionTimeSec: 60, spawnIntervalSec: 10 });
    await startMatch(page);
    const final = await playWithBot(page, 62_000);
    expect(final.phase).toBe('ended');
    expect(final.endReason).toBe('time_up');
    expect(final.remainingMs).toBe(0);
    expect(final.elapsedMs).toBeCloseTo(60_000, -1);
    expect(final.projectiles).toHaveLength(0);

    const frozen = await state(page);
    // The end banner stays for 2.4 s of session time, so stay below it while probing the freeze.
    await advance(page, 1000);
    // Controls are released once the match is over (touch buttons are disabled, keys unbound).
    await page.keyboard.down('KeyW');
    await advance(page, 400);
    await page.keyboard.up('KeyW');
    const after = await state(page);
    expect(after.tick).toBe(frozen.tick);
    expect(after.player).toEqual(frozen.player);
    expect(after.score).toBe(frozen.score);
    expect(after.spawnCount).toBe(frozen.spawnCount);
    await expect(page.getByText('Time up!').first()).toBeVisible();
    await waitForResult(page);
  });

  test('ends when the player is destroyed and Play Again starts a clean match', async ({ page }) => {
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1 });
    await startMatch(page);
    const final = await sinkIdle(page);
    expect(final.phase).toBe('ended');
    expect(final.endReason).toBe('destroyed');
    expect(final.player.hp).toBe(0);
    expect(final.remainingMs).toBeGreaterThan(0);
    await waitForResult(page);
    await expect(page.getByTestId('result-reason')).toHaveText('Destroyed');

    await page.getByRole('button', { name: 'Play Again' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.getState()?.tick === 0 || (window.__PIRATE_BATTLE_TEST__?.getState()?.tick ?? 99) < 30);
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
    const fresh = await state(page);
    expect(fresh.phase).toBe('running');
    expect(fresh.player.hp).toBe(fresh.player.maxHp);
    expect(fresh.score).toBe(0);
    expect(fresh.enemies).toHaveLength(0);
    expect(fresh.projectiles).toHaveLength(0);
    expect(fresh.remainingMs).toBeGreaterThan(59_000);
    await expect(page.getByTestId('hud-health')).toHaveText('100/100');
    await expect(page.locator('canvas[data-backend]')).toHaveCount(1);
  });
});

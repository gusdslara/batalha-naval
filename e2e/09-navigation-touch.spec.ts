import { expect, test } from '@playwright/test';
import { advance, collectConsoleErrors, openApp, startMatch, state } from './support/game';

test.describe('9 · Abandoning, repeated navigation and touch controls', () => {
  test('leaving or refreshing mid-match never records it', async ({ page }) => {
    await openApp(page, { seed: 6, sessionTimeSec: 60, spawnIntervalSec: 2 });
    await startMatch(page);
    await advance(page, 5000);
    await page.getByRole('button', { name: 'Pause game' }).click();
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await dialog.getByRole('button', { name: 'Main Menu' }).click();
    await dialog.getByRole('button', { name: 'Leave' }).click();
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();

    await startMatch(page);
    await advance(page, 3000);
    await page.reload(); // refresh during combat abandons the match
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
    await expect(page.getByTestId('last-voyage')).toHaveCount(0);

    await page.getByRole('button', { name: 'Match History' }).click();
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
      await page.getByRole('button', { name: 'Ranking' }).click();
      await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible();
      await startMatch(page);
      await advance(page, 1000);
      await expect(page.locator('canvas')).toHaveCount(1);
      await page.getByRole('button', { name: 'Pause game' }).click();
      await page.getByRole('button', { name: 'Restart' }).click();
      await page.waitForFunction(() => (window.__PIRATE_BATTLE_TEST__?.getState()?.tick ?? 99) < 30);
      await expect(page.locator('canvas')).toHaveCount(1);
      await page.getByRole('button', { name: 'Pause game' }).click();
      await page.getByRole('button', { name: 'Main Menu' }).click();
      await page.getByRole('button', { name: 'Leave' }).click();
      await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('touch controls steer and fire at the same time (multi-touch)', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch device only');
    await openApp(page, { seed: 6, sessionTimeSec: 60, spawnIntervalSec: 10 });
    await startMatch(page);
    const controls = page.getByTestId('touch-controls');
    await expect(controls).toBeVisible();

    const center = async (name: string) => {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const forward = await center('Sail forward');
    const turn = await center('Turn to starboard (right)');
    const fire = await center('Fire port broadside');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchEnd' | 'touchMove', points: Array<{ x: number; y: number; id: number }>) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id })) });

    const before = await state(page);
    // Three fingers down at once: forward + turn + fire.
    await touch('touchStart', [{ ...forward, id: 1 }, { ...turn, id: 2 }, { ...fire, id: 3 }]);
    await advance(page, 800);
    const during = await state(page);
    await touch('touchEnd', []);
    await advance(page, 100);
    const after = await state(page);

    expect(during.player.speed).toBeGreaterThan(0);
    expect(during.player.heading).toBeGreaterThan(before.player.heading);
    expect(during.projectiles.filter((p) => p.weapon === 'left').length + (during.player.cooldowns.left > 0 ? 3 : 0)).toBeGreaterThanOrEqual(3);
    const releasedHeading = after.player.heading;
    await advance(page, 500);
    expect((await state(page)).player.heading).toBeCloseTo(releasedHeading, 5); // nothing stays pressed
  });
});

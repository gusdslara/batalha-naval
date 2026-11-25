import { expect, test } from '@playwright/test';
import { advance, aimAt, hold, islandDistance, openApp, press, release, startMatch, state } from './support/game';

test.describe('3 · Movement, rotation, arena limits and islands', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, { seed: 11, sessionTimeSec: 120, spawnIntervalSec: 10 });
    await startMatch(page);
  });

  test('sails forward along the heading and turns both ways', async ({ page }) => {
    const start = await state(page);
    expect(start.player.speed).toBe(0);
    await hold(page, 'KeyW', 1000);
    const moved = await state(page);
    expect(moved.player.y).toBeLessThan(start.player.y - 40); // bow starts pointing north
    expect(Math.abs(moved.player.x - start.player.x)).toBeLessThan(1);

    await hold(page, 'KeyD', 400);
    const right = await state(page);
    expect(right.player.heading).toBeGreaterThan(moved.player.heading);
    await hold(page, 'KeyA', 800);
    expect((await state(page)).player.heading).toBeLessThan(right.player.heading);

    await advance(page, 3000); // no thrust: the ship coasts to a stop
    expect((await state(page)).player.speed).toBe(0);
  });

  test('cannot leave the visible arena', async ({ page }) => {
    await hold(page, 'KeyW', 6000);
    const s = await state(page);
    expect(s.player.y).toBeGreaterThanOrEqual(s.player.radius);
    expect(s.player.y).toBeLessThan(s.player.radius + 12);
  });

  test('cannot sail through an island and slides along its shore', async ({ page }) => {
    const s0 = await state(page);
    const island = s0.config.arena.islands.find((i) => i.id === 'north-west')!;
    await aimAt(page, island.x + island.width / 2, island.y + island.height / 2);
    await press(page, 'KeyW');
    let minDistance = Infinity;
    for (let i = 0; i < 40; i++) {
      await advance(page, 100);
      const s = await state(page);
      minDistance = Math.min(minDistance, islandDistance(s.player.x, s.player.y, island));
    }
    await release(page, 'KeyW');
    const s = await state(page);
    expect(minDistance).toBeGreaterThanOrEqual(s.player.radius - 0.5);
    expect(islandDistance(s.player.x, s.player.y, island)).toBeLessThan(s.player.radius + 6); // resting on the shore
  });
});

import { expect, test } from '@playwright/test';
import { DEFAULT_GAMEPLAY } from '../src/game/config/gameplay';
import { advance, aimAt, events, hold, islandDistance, openApp, press, release, startMatch, state } from './support/game';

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

  test('sails out of the first picture, but not past the limit of the sea', async ({ page }) => {
    const { view } = await state(page);
    await hold(page, 'KeyW', 6000);
    expect((await state(page)).player.y).toBeLessThan(view.top); // the open sea goes on where the picture ended
    await hold(page, 'KeyW', 14_000); // seed 11: nothing lies between the start and the northern limit
    const s = await state(page);
    expect(s.player.y).toBeGreaterThanOrEqual(s.player.radius);
    expect(s.player.y).toBeLessThan(s.player.radius + 12);
  });

  test('touches the drawn shore of an island and never gets stuck there', async ({ page }) => {
    const { config } = await state(page);
    const island = config.arena.islands.find((i) => i.kind === 'wreck')!; // seed 11: the nearest one
    await aimAt(page, island.x + island.width / 2, island.y + island.height / 2);
    await press(page, 'KeyW');
    let hull = Infinity;
    let ends = Infinity;
    let touched: { x: number; y: number } | null = null;
    const look = async () => {
      const { player } = await state(page);
      // A hull is round in the middle, and its bow and stern count as well (`bow`, `stern` in the config).
      const at = (reach: number) => islandDistance(player.x + Math.cos(player.heading) * reach, player.y + Math.sin(player.heading) * reach, island);
      hull = Math.min(hull, at(0) - player.radius);
      ends = Math.min(ends, at(DEFAULT_GAMEPLAY.player.bow!), at(-DEFAULT_GAMEPLAY.player.stern!));
      return player;
    };
    for (let i = 0; i < 80 && !touched; i++) {
      await advance(page, 100);
      const player = await look();
      if ((await events(page)).some((e) => e.type === 'aground' && e.shipId === player.id)) touched = player;
    }
    expect(touched).not.toBeNull();
    expect(Math.min(hull, ends)).toBeLessThan(3); // nothing invisible held it off the land

    // The bow is in the sand and the wheel goes over: the shore leads the ship around, whatever the device.
    await press(page, 'KeyD');
    let moved = 0;
    for (let i = 0; i < 40; i++) {
      await advance(page, 100);
      const player = await look();
      moved = Math.max(moved, Math.hypot(player.x - touched!.x, player.y - touched!.y));
    }
    await release(page, 'KeyD');
    await release(page, 'KeyW');
    expect(moved).toBeGreaterThan(80);
    expect(hull).toBeGreaterThanOrEqual(-0.5); // and at no time was the hull inside the outline
  });
});

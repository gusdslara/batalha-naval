import { expect, test } from '@playwright/test';
import { advance, aimAt, events, hold, openApp, startMatch, state, tap } from './support/game';

test.describe('4 · Front and broadside fire, damage, cooldown and score', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, { seed: 3, sessionTimeSec: 120, spawnIntervalSec: 10 });
    await startMatch(page);
  });

  test('bow cannon fires one shot and respects its cooldown', async ({ page }) => {
    await tap(page, 'Space');
    const s = await state(page);
    expect(s.projectiles.filter((p) => p.weapon === 'front')).toHaveLength(1);
    expect(s.player.cooldowns.front).toBeGreaterThan(0.4);
    await hold(page, 'Space', 300); // still reloading
    const fired = (await events(page)).filter((e) => e.type === 'fired' && e.kind === 'player');
    expect(fired).toHaveLength(1);
    await hold(page, 'Space', 400); // reload (0.45 s) completes while held
    expect((await events(page)).filter((e) => e.type === 'fired' && e.kind === 'player')).toHaveLength(2);
    if (await page.evaluate(() => document.documentElement.dataset.input !== 'touch')) {
      await expect(page.getByRole('listitem', { name: /Bow cannon \(Space\): reloading/ })).toBeVisible();
    }
  });

  test('broadsides fire three parallel shots to port and starboard', async ({ page }) => {
    await tap(page, 'KeyQ');
    let s = await state(page);
    const port = s.projectiles.filter((p) => p.weapon === 'left');
    expect(port).toHaveLength(3);
    expect(new Set(port.map((p) => `${p.vx},${p.vy}`)).size).toBe(1); // parallel: same velocity
    expect(port[0]!.vx).toBeLessThan(0); // heading north → port is west
    await tap(page, 'KeyE');
    s = await state(page);
    const starboard = s.projectiles.filter((p) => p.weapon === 'right');
    expect(starboard).toHaveLength(3);
    expect(starboard[0]!.vx).toBeGreaterThan(0);
    await tap(page, 'KeyQ'); // port still reloading
    expect((await state(page)).projectiles.filter((p) => p.weapon === 'left')).toHaveLength(3);
  });

  test('hits apply damage once and a kill scores exactly once', async ({ page }) => {
    await advance(page, 1600); // first enemy (a chaser) appears
    let s = await state(page);
    const enemy = s.enemies[0]!;
    expect(enemy.kind).toBe('chaser');
    const damage = s.config.player.front.damage;

    const countHits = async () => (await events(page)).filter((e) => e.type === 'shipHit' && e.shipId === enemy.id).length;
    const shotsInFlight = async () => (await state(page)).projectiles.filter((p) => p.owner === 'player').length;
    // One shot at a time: the next one is fired only after this one hit or fell into the sea.
    let hits = 0;
    for (let i = 0; i < 40 && hits < 1; i++) {
      s = await state(page);
      const target = s.enemies.find((e) => e.id === enemy.id)!;
      await aimAt(page, target.x, target.y, 0.04);
      await tap(page, 'Space');
      do {
        await advance(page, 50);
        hits = await countHits();
      } while (hits < 1 && (await shotsInFlight()) > 0);
    }
    expect(hits).toBe(1);
    s = await state(page);
    expect(s.enemies.find((e) => e.id === enemy.id)!.hp).toBe(enemy.maxHp - damage);
    expect(await shotsInFlight()).toBe(0); // the projectile was consumed

    for (let i = 0; i < 40; i++) {
      s = await state(page);
      const target = s.enemies.find((e) => e.id === enemy.id);
      if (!target?.alive) break;
      await aimAt(page, target.x, target.y, 0.04);
      await hold(page, 'Space', 50);
      await advance(page, 400);
    }
    s = await state(page);
    expect(s.score).toBe(15); // what a chaser is worth, first of its chain
    await expect(page.getByTestId('hud-score')).toHaveText('15');
    await advance(page, 2000);
    expect((await state(page)).score).toBe(15); // a wreck can't be scored twice
    const destroyed = (await events(page)).filter((e) => e.type === 'destroyed' && e.shipId === enemy.id);
    expect(destroyed).toHaveLength(1);
    expect(destroyed[0]!.byPlayer).toBe(true);
  });
});

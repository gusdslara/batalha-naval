import { expect, test } from '@playwright/test';
import { advance, events, openApp, startMatch, state } from './support/game';

test.describe('5 · Chaser and Shooter behaviour, spawn interval', () => {
  test('ships arrive to the beat of the configured interval, keep their distance and include both types', async ({ page }) => {
    await openApp(page, { seed: 5, sessionTimeSec: 60, spawnIntervalSec: 2 });
    await startMatch(page);
    const { player: start } = await state(page); // nobody touches the controls: the ship stays here
    const spawns = async () => (await events(page)).filter((e) => e.type === 'spawned');
    // The first beat is at 1.5 s, and every second one of the opening is a rest: one ship each 4 s.
    await advance(page, 1400);
    expect(await spawns()).toHaveLength(0);
    await advance(page, 200);
    expect(await spawns()).toHaveLength(1);
    await advance(page, 3800);
    expect(await spawns()).toHaveLength(1);
    await advance(page, 200);
    const arrived = await spawns();
    expect(arrived.map((e) => e.kind)).toEqual(['chaser', 'shooter']);
    for (const e of arrived) expect(Math.hypot(e.x - start.x, e.y - start.y)).toBeGreaterThanOrEqual((await state(page)).config.minSpawnDistance);
    // Few ships that matter: there are never more than two afloat at the start.
    for (let i = 0; i < 12; i++) {
      await advance(page, 1000);
      const s = await state(page);
      if (s.phase !== 'running' || s.elapsedMs > 24_000) break;
      expect(s.enemies.filter((e) => e.alive).length).toBeLessThanOrEqual(2);
    }
  });

  test('a longer interval in Options brings the second ship later', async ({ page }) => {
    await openApp(page, { seed: 5, sessionTimeSec: 60, spawnIntervalSec: 4 });
    await startMatch(page);
    await advance(page, 9400);
    expect((await state(page)).spawnCount).toBe(1); // at an interval of 2 s it came at 5.5 s
    await advance(page, 200);
    expect((await state(page)).spawnCount).toBe(2);
  });

  test('a chaser hunts the player, rams it, explodes and scores nothing', async ({ page }) => {
    await openApp(page, { seed: 9, sessionTimeSec: 60, spawnIntervalSec: 10 });
    await startMatch(page);
    await advance(page, 1600);
    let s = await state(page);
    const chaser = s.enemies.find((e) => e.kind === 'chaser')!;
    const distance = () => Math.hypot(chaser.x - s.player.x, chaser.y - s.player.y);
    let last = distance();
    let approaching = 0;
    for (let i = 0; i < 20; i++) {
      await advance(page, 250);
      s = await state(page);
      const c = s.enemies.find((e) => e.id === chaser.id);
      if (!c?.alive) break;
      const d = Math.hypot(c.x - s.player.x, c.y - s.player.y);
      if (d < last) approaching++;
      last = d;
    }
    expect(approaching).toBeGreaterThan(3);
    await advance(page, 4000);
    s = await state(page);
    const rams = (await events(page)).filter((e) => e.type === 'chaserRammed');
    expect(rams.length).toBeGreaterThanOrEqual(1);
    expect(s.player.hp).toBeLessThanOrEqual(s.player.maxHp - s.config.chaser.collisionDamage);
    expect(s.score).toBe(0);
    expect(s.enemies.find((e) => e.id === chaser.id)?.alive ?? false).toBe(false);
  });

  test('a shooter closes in and fires only within its attack range', async ({ page }) => {
    await openApp(page, { seed: 9, sessionTimeSec: 60, spawnIntervalSec: 2 });
    await startMatch(page);
    await advance(page, 5600); // chaser at 1.5 s, a rest, shooter at 5.5 s
    let s = await state(page);
    const shooter = s.enemies.find((e) => e.kind === 'shooter')!;
    expect(shooter).toBeDefined();
    const startDistance = Math.hypot(shooter.x - s.player.x, shooter.y - s.player.y);
    expect(startDistance).toBeGreaterThan(s.config.shooter.attackRange); // spawned out of range
    expect((await events(page)).filter((e) => e.type === 'fired' && e.shipId === shooter.id)).toHaveLength(0);

    let shots: Array<{ range?: number }> = [];
    for (let i = 0; i < 40 && shots.length < 2; i++) {
      await advance(page, 250);
      shots = (await events(page)).filter((e) => e.type === 'fired' && e.shipId === shooter.id);
    }
    s = await state(page);
    const now = s.enemies.find((e) => e.id === shooter.id);
    expect(shots.length).toBeGreaterThanOrEqual(1);
    for (const shot of shots) expect(shot.range!).toBeLessThanOrEqual(s.config.shooter.attackRange);
    if (now?.alive) expect(Math.hypot(now.x - s.player.x, now.y - s.player.y)).toBeLessThan(startDistance);
    const enemyShots = s.projectiles.filter((p) => p.owner === 'enemy').length + (await events(page)).filter((e) => e.type === 'shipHit' && e.kind === 'player').length;
    expect(enemyShots).toBeGreaterThan(0);
  });
});

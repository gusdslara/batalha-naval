import { describe, expect, test } from 'bun:test';
import type { PropConfig } from '../../config/gameplay';
import { spawnProjectile } from '../combat';
import { lob } from '../enemies';
import type { World } from '../types';
import { drainEvents } from '../world';
import { addDummy, island, ofType, quietWorld, run, runUntil, sea } from './helpers';

const STEPS = 60;
const immortal = (world: World) => Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });

describe('forts', () => {
  const fortWorld = (distance: number, extra = [] as ReturnType<typeof island>[]) => quietWorld(sea([island('fort', 1200, 1200 - distance, { kind: 'fort' }), ...extra]));

  test('a fort aims where everybody can see it, then fires over its own beach', () => {
    const world = fortWorld(280);
    const { fort } = world.config;
    const { hit: aiming, steps: aimedAt } = runUntil(world, 'aiming');
    expect(aiming).toMatchObject({ kind: 'fort', shipId: -1, sec: fort.windup, x: 1200, y: 920 });
    expect(world.sites[0]!.active).toBe(true);
    const { hit: fired, steps } = runUntil(world, 'fired');
    expect(fired).toMatchObject({ kind: 'fort', weapon: 'enemy', shipId: -1 });
    expect(steps).toBe(Math.round(fort.windup * STEPS));
    expect(aimedAt).toBeLessThanOrEqual(2);
    // The ball leaves from the tower in the middle of the island and still gets to the ship.
    const { hit } = runUntil(world, 'shipHit');
    expect(hit).toMatchObject({ kind: 'player', damage: fort.weapon.damage, cause: 'fort' });
    // Then a full reload, of which the last part is the next warning.
    const next = runUntil(world, 'fired');
    expect(next.steps).toBeGreaterThanOrEqual(Math.round(fort.weapon.cooldown * STEPS) - 80);
    expect(ofType(next.events, 'aiming')).toHaveLength(1);
  });

  test('out of its range, or behind another island, a fort stays quiet', () => {
    const far = fortWorld(460);
    expect(far.config.fort.range).toBeLessThan(460);
    expect(ofType(run(far, 600), 'aiming')).toHaveLength(0);
    const hidden = fortWorld(290, [island('rock', 1200, 1100, { width: 120, height: 60, cornerRadius: 28 })]);
    const events = run(hidden, 600);
    expect(ofType(events, 'aiming')).toHaveLength(0);
    expect(ofType(events, 'fired')).toHaveLength(0);
  });

  test('sailing out of range during the aim calls the shot off', () => {
    const world = fortWorld(280);
    runUntil(world, 'aiming');
    world.player.y += 200;
    expect(ofType(run(world, 300), 'fired')).toHaveLength(0);
    expect(world.sites[0]!.active).toBe(false);
  });

  test('a fort never aims from where an upright phone or a lying one does not show it', () => {
    // 400 units to the side is inside its range and on a wide screen, but off an upright phone.
    const side = quietWorld(sea([island('fort', 1200 + 400, 1200, { kind: 'fort' })]));
    expect(side.config.fort.range).toBeGreaterThan(400);
    expect(ofType(run(side, 600), 'aiming')).toHaveLength(0);
    const above = fortWorld(400);
    expect(ofType(run(above, 600), 'aiming')).toHaveLength(0);
    // The same distance in a small arena, which every screen shows whole: there the range alone decides.
    const small = quietWorld({ width: 1280, height: 720, margin: 8, islands: [island('fort', 1040, 360, { kind: 'fort', width: 120, height: 120 })], playerSpawn: { x: 640, y: 360, heading: 0 } });
    expect(ofType(run(small, 600), 'aiming').length).toBeGreaterThan(0);
  });

  test('the player\'s shots wear a fort down; in ruins it gives points, a chest, and peace', () => {
    const world = fortWorld(300);
    immortal(world);
    world.objectives = [];
    const { fort, score, player } = world.config;
    const events = run(world, 60 * 8, { fireFront: true });
    const hits = ofType(events, 'siteHit');
    expect(hits).toHaveLength(Math.ceil(fort.maxHp / player.front.damage));
    expect(hits[0]).toMatchObject({ island: 0, damage: player.front.damage, hp: fort.maxHp - player.front.damage });
    expect(ofType(events, 'fortDestroyed')).toEqual([{ type: 'fortDestroyed', island: 0, x: 1200, y: 900 }]);
    expect(ofType(events, 'scored').filter((e) => e.reason === 'fort')[0]).toMatchObject({ points: score.fort });
    expect(world.tally.forts).toBe(1);
    // The chest floats on the player's side of the island, in the water.
    const chest = world.pickups.find((p) => p.kind === 'chest')!;
    expect(chest.y).toBeGreaterThan(900 + 90);
    expect(chest.y).toBeLessThan(1200);
    drainEvents(world);
    const after = run(world, 600);
    expect(ofType(after, 'aiming')).toHaveLength(0);
    expect(ofType(after, 'fired')).toHaveLength(0);
    // More shots at the ruin are shots at an island.
    expect(ofType(run(world, 120, { fireFront: true }), 'siteHit')).toHaveLength(0);
  });

  test('only the player\'s shots count, and only on a fort', () => {
    const world = quietWorld(sea([island('fort', 1200, 900, { kind: 'fort' }), island('plain', 1500, 1200)]));
    immortal(world);
    spawnProjectile(world, 'enemy', 'enemy', 99, 1200, 1100, -Math.PI / 2, 400, 1, 50);
    world.player.heading = 0;
    const events = run(world, 90, { fireFront: true });
    expect(ofType(events, 'islandImpact').length).toBeGreaterThanOrEqual(2);
    expect(ofType(events, 'siteHit')).toHaveLength(0);
    expect(world.sites[0]!.hp).toBe(world.config.fort.maxHp);
  });
});

describe('ports', () => {
  const portWorld = () => quietWorld(sea([island('port', 1200, 1000, { kind: 'port', harbour: { x: 1200, y: 1180 } })]));

  test('a hurt ship that lies in the harbour is mended, point by point', () => {
    const world = portWorld();
    world.player.hp = 40;
    const events = run(world, 2 * STEPS);
    expect(ofType(events, 'repairing')[0]).toEqual({ type: 'repairing', island: 0, on: true });
    // Whole points only: the fraction of the last step is carried over.
    const mended = world.player.hp - 40;
    expect(mended).toBeGreaterThanOrEqual(world.config.port.repairPerSec * 2 - 1);
    expect(mended).toBeLessThanOrEqual(world.config.port.repairPerSec * 2);
    expect(world.sites[0]!.stock).toBe(world.config.port.stock - mended);
    expect(world.tally.healed).toBe(mended);
  });

  test('a port has a limited stock for the whole match', () => {
    const world = portWorld();
    world.player.hp = 10;
    const events = run(world, 10 * STEPS);
    expect(world.player.hp).toBe(10 + world.config.port.stock);
    expect(ofType(events, 'repairing').at(-1)).toEqual({ type: 'repairing', island: 0, on: false, why: 'empty' });
    world.player.hp = 10;
    expect(ofType(run(world, 120), 'repairing')).toHaveLength(0);
  });

  test('it stops when the hull is whole, and when the ship sails on', () => {
    const world = portWorld();
    world.player.hp = 95;
    expect(ofType(run(world, 2 * STEPS), 'repairing').at(-1)).toMatchObject({ on: false, why: 'whole' });
    world.player.hp = 50;
    run(world, 30);
    expect(world.sites[0]!.active).toBe(true);
    world.player.x += 400;
    expect(ofType(run(world, 2), 'repairing').at(-1)).toMatchObject({ on: false, why: 'away' });
  });

  test('a ship that races through the harbour gets nothing: mending means slowing down', () => {
    const world = portWorld();
    world.player.hp = 40;
    Object.assign(world.player, { x: 800, y: 1200, heading: 0 });
    const events = run(world, 5 * STEPS, { forward: true });
    expect(world.player.x).toBeGreaterThan(1200 + world.config.port.radius);
    expect(ofType(events, 'repairing').filter((e) => e.on)).toHaveLength(0);
    expect(world.player.hp).toBe(40);
  });
});

describe('the volcano', () => {
  const volcanoWorld = () => quietWorld(sea([island('volcano', 1200, 800, { kind: 'volcano', width: 220, height: 220, cornerRadius: 110, look: 'rock' })]));

  test('warns, then throws its bombs, and does it again and again', () => {
    const world = volcanoWorld();
    immortal(world);
    const { volcano } = world.config;
    const warning = runUntil(world, 'eruptionWarning');
    expect(warning.steps).toBe(Math.round((volcano.first - volcano.warningSec) * STEPS));
    expect(warning.hit).toMatchObject({ island: 0, sec: volcano.warningSec });
    const erupted = runUntil(world, 'erupted');
    expect(erupted.steps).toBe(Math.round(volcano.warningSec * STEPS));
    const bombs = ofType(erupted.events, 'lobbed');
    expect(bombs).toHaveLength(volcano.bombs);
    for (const bomb of bombs) {
      expect(bomb).toMatchObject({ source: 'volcano', fromX: 1200, fromY: 800, radius: volcano.shell.radius, flightSec: volcano.shell.flightSec });
      expect(Math.hypot(bomb.x - 1200, bomb.y - 800)).toBeLessThanOrEqual(volcano.range + 90 + 1e-6);
    }
    // The ship in range is aimed at; the others fall around the mountain.
    expect(bombs.filter((b) => Math.hypot(b.x - world.player.x, b.y - world.player.y) <= 90)).toHaveLength(1);
    const landed = run(world, Math.round(volcano.shell.flightSec * STEPS) + 1);
    expect(ofType(landed, 'shellLanded')).toHaveLength(volcano.bombs);
    expect(world.shells).toHaveLength(0);
    const again = runUntil(world, 'erupted');
    expect(ofType(again.events, 'eruptionWarning')).toHaveLength(1);
    expect(again.steps + landed.length * 0 + Math.round(volcano.shell.flightSec * STEPS) + 1).toBe(Math.round(volcano.period * STEPS));
  });

  test('its bombs hurt whoever is under them, enemies included, and such wrecks are nobody\'s', () => {
    const world = quietWorld();
    const { shell } = world.config.volcano;
    const shooter = addDummy(world, 'shooter', 1200, 1200 - 40);
    (world.config.shooter as { maxHp: number }).maxHp = 10;
    shooter.hp = 10;
    lob(world, 'volcano', -1, 600, 600, 1200, 1180, shell);
    const events = run(world, Math.round(shell.flightSec * STEPS) + 1);
    expect(ofType(events, 'shellLanded')[0]).toMatchObject({ source: 'volcano', hits: 2 });
    expect(world.player.hp).toBe(100 - shell.damage);
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: shooter.id, byPlayer: false, cause: 'lava' });
    expect(world.score).toBe(0);
  });

  test('a bomb can be sailed out from under: it lands where it was aimed', () => {
    const world = quietWorld();
    const { shell } = world.config.volcano;
    lob(world, 'volcano', -1, 600, 600, 1200, 1200, shell);
    const events = run(world, Math.round(shell.flightSec * STEPS) + 1, { forward: true });
    expect(ofType(events, 'shellLanded')[0]).toMatchObject({ hits: 0, x: 1200, y: 1200 });
    expect(world.player.hp).toBe(100);
  });
});

describe('powder barrels', () => {
  const barrels = (...at: Array<[number, number]>): PropConfig[] => at.map(([x, y]) => ({ kind: 'barrel', x, y }));

  test('a shot sets a barrel off; enemy hulls in the blast are the player\'s', () => {
    const world = quietWorld(sea([], barrels([1200, 1000])));
    const chaser = addDummy(world, 'chaser', 1200 + 60, 1000);
    const { hit, events } = runUntil(world, 'explosion', { fireFront: true });
    expect(hit).toMatchObject({ x: 1200, y: 1000, radius: world.config.barrel.blastRadius, source: 'barrel', byPlayer: true, chain: 0 });
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: chaser.id, byPlayer: true, cause: 'barrel' });
    expect(world.score).toBeGreaterThanOrEqual(world.config.score.values.chaser);
    expect(world.tally.sunkBy.barrel).toBe(1);
    expect(world.barrels).toHaveLength(0);
    // 200 units away: nothing for the player.
    expect(world.player.hp).toBe(100);
  });

  test('barrels set each other off, one after another, and the credit goes down the chain', () => {
    const world = quietWorld(sea([], barrels([1200, 1000], [1200, 930], [1200, 860])));
    const far = addDummy(world, 'shooter', 1200, 800);
    const { events: first } = runUntil(world, 'explosion', { fireFront: true });
    const rest = run(world, 40);
    const blasts = ofType([...first, ...rest], 'explosion');
    expect(blasts.map((e) => e.chain)).toEqual([0, 1, 2]);
    expect(blasts.every((e) => e.byPlayer)).toBe(true);
    // Each link waits a moment: a chain is seen and heard as a run, not as one bang.
    const delay = Math.round(world.config.barrel.chainDelay * STEPS);
    expect(rest.length).toBeGreaterThan(0);
    const ticks: number[] = [];
    const again = quietWorld(sea([], barrels([1200, 1000], [1200, 930], [1200, 860])));
    for (let i = 0; i < 200 && ticks.length < 3; i++) if (ofType(run(again, 1, { fireFront: true }), 'explosion').length) ticks.push(i);
    expect(ticks[1]! - ticks[0]!).toBeGreaterThanOrEqual(delay);
    expect(ticks[2]! - ticks[1]!).toBeGreaterThanOrEqual(delay);
    // Only the last barrel reaches the ship at the end of the row.
    expect(far.hp).toBe(far.maxHp - world.config.barrel.damage);
  });

  test('a barrel under the bow costs one hit, however many go off after it', () => {
    const world = quietWorld(sea([], barrels([1200, 1200 - 50], [1200 + 40, 1200 - 60], [1200 - 40, 1200 - 60])));
    const events = run(world, 60, { forward: true });
    expect(ofType(events, 'explosion')).toHaveLength(3);
    expect(world.player.hp).toBe(100 - world.config.barrel.playerDamage);
    expect(ofType(events, 'shipHit')).toHaveLength(1);
    expect(ofType(events, 'shipHit')[0]).toMatchObject({ kind: 'player', cause: 'barrel' });
  });

  test('an enemy that sails or shoots into a barrel does it at its own risk and to nobody\'s credit', () => {
    const world = quietWorld(sea([], barrels([600, 600])));
    world.objectives = [];
    const chaser = addDummy(world, 'chaser', 600 + 20, 600);
    const events = run(world, 3);
    expect(ofType(events, 'explosion')[0]).toMatchObject({ byPlayer: false });
    expect(chaser.alive).toBe(false);
    expect(world.score).toBe(0);
    expect(world.kills.chaser).toBe(0);

    const shot = quietWorld(sea([], barrels([600, 600])));
    const shooter = addDummy(shot, 'shooter', 600 + 50, 600);
    spawnProjectile(shot, 'enemy', 'enemy', 999, 600, 500, Math.PI / 2, 400, 1, 8);
    const blast = runUntil(shot, 'explosion');
    expect(blast.hit.byPlayer).toBe(false);
    expect(shooter.hp).toBe(shooter.maxHp - shot.config.barrel.damage);
  });

  test('a bomb from the sky sets barrels off too', () => {
    const world = quietWorld(sea([], barrels([600, 600])));
    lob(world, 'mortar', 999, 300, 300, 610, 600, world.config.mortar.shell);
    const events = run(world, Math.round(world.config.mortar.shell.flightSec * STEPS) + 2);
    expect(ofType(events, 'explosion')).toHaveLength(1);
  });
});

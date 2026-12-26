import { describe, expect, test } from 'bun:test';
import { UPGRADE_IDS } from '../../config/gameplay';
import { damagePlayer } from '../combat';
import { dropCrate, spawnPickup } from '../pickups';
import { xpForLevel } from '../progress';
import { EMPTY_INPUT, type World } from '../types';
import { drainEvents, stepWorld } from '../world';
import { addDummy, addEnemy, NORTH, ofType, quietWorld, run, upgrade } from './helpers';

const STEPS = 60;

/** Puts cards on the table without sailing for coins: a level is owed, the next step lays them out. */
function openChoice(world: World, options?: World['choice'] extends infer C ? (C extends { options: infer O } ? O : never) : never) {
  world.progress.owed.push('level');
  run(world, 1);
  expect(world.phase).toBe('choosing');
  if (options) world.choice!.options = options;
  run(world, world.config.xp.choiceLockSteps);
}

describe('the dash', () => {
  test('is a short burst straight ahead, then a wait', () => {
    const world = quietWorld();
    const { dash, maxSpeed } = world.config.player;
    const events = run(world, 1, { ability: true });
    expect(ofType(events, 'dashed')).toHaveLength(1);
    expect(world.player.speed).toBeCloseTo(maxSpeed * dash.speedFactor, 6);
    run(world, dash.duration * STEPS - 1);
    const burst = world.config.player.spawn.y - world.player.y;
    expect(burst).toBeGreaterThan(maxSpeed * dash.speedFactor * dash.duration * 0.95);
    // The burst is braked off: one second later the ship is back to what its sails give.
    run(world, STEPS, { forward: true });
    expect(world.player.speed).toBeLessThanOrEqual(maxSpeed + 1e-6);
    expect(world.tally.dashes).toBe(1);
  });

  test('held down, it goes off again exactly when it is ready, and says so', () => {
    const world = quietWorld();
    const { cooldown } = world.config.player.dash;
    const events = run(world, cooldown * STEPS * 2 + 5, { ability: true });
    expect(ofType(events, 'dashed')).toHaveLength(3);
    expect(ofType(events, 'dashReady')).toHaveLength(2);
    const order = events.filter((e) => e.type === 'dashed' || e.type === 'dashReady').map((e) => e.type);
    expect(order).toEqual(['dashed', 'dashReady', 'dashed', 'dashReady', 'dashed']);
  });

  test('the bow of a dashing ship sinks a chaser instead of being blown up by it', () => {
    const world = quietWorld();
    const chaser = addDummy(world, 'chaser', 1200, 1200 - 90);
    const events = run(world, 40, { ability: true });
    const rammed = ofType(events, 'rammed');
    expect(rammed).toHaveLength(1);
    expect(rammed[0]).toMatchObject({ shipId: chaser.id, kind: 'chaser', damage: world.config.player.dash.ramDamage });
    expect(ofType(events, 'chaserRammed')).toHaveLength(0);
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: chaser.id, byPlayer: true, cause: 'ram' });
    expect(world.player.hp).toBe(world.player.maxHp);
    expect(world.score).toBe(world.config.score.values.chaser);
    expect(world.tally.sunkBy.ram).toBe(1);
  });

  test('each ship is rammed once per burst, and the ship is not stopped by it', () => {
    const world = quietWorld();
    const shooter = addDummy(world, 'shooter', 1200, 1200 - 90);
    const events = run(world, 40, { ability: true });
    expect(ofType(events, 'rammed')).toHaveLength(1);
    expect(shooter.hp).toBe(world.config.shooter.maxHp - world.config.player.dash.ramDamage);
    expect(shooter.alive).toBe(true);
    // Pushed aside, never overlapped.
    expect(Math.hypot(shooter.x - world.player.x, shooter.y - world.player.y)).toBeGreaterThanOrEqual(shooter.radius + world.player.radius - 1e-6);
  });

  test('a chaser that was rammed and survived is dazed, not armed', () => {
    const world = quietWorld();
    (world.config.chaser as { maxHp: number }).maxHp = 100;
    const chaser = addDummy(world, 'chaser', 1200, 1200 - 90);
    run(world, 20, { ability: true });
    expect(chaser.alive).toBe(true);
    expect(chaser.charge?.phase).toBe('rest');
  });
});

describe('coins and levels', () => {
  test('a coin under the hull is taken, and enough of them make a level', () => {
    const world = quietWorld();
    const need = xpForLevel(world.config, 0);
    spawnPickup(world, 'coin', 1200, 1210, need - 1);
    let events = run(world, 1);
    expect(ofType(events, 'pickupTaken')[0]).toMatchObject({ kind: 'coin', value: need - 1 });
    expect(world.progress).toMatchObject({ level: 0, xp: need - 1 });
    expect(world.phase).toBe('running');
    spawnPickup(world, 'coin', 1200, 1210, 1);
    events = run(world, 1);
    expect(ofType(events, 'levelUp')).toEqual([{ type: 'levelUp', level: 1 }]);
    expect(world.progress).toMatchObject({ level: 1, xp: 0, toNext: xpForLevel(world.config, 1) });
    expect(world.tally.coins).toBe(need);
  });

  test('each level costs more than the one before', () => {
    const world = quietWorld();
    const costs = [0, 1, 2, 3, 4, 5].map((level) => xpForLevel(world.config, level));
    for (let i = 1; i < costs.length; i++) expect(costs[i]!).toBeGreaterThan(costs[i - 1]!);
  });

  test('coins drift to a ship that is near, and only to one that is near', () => {
    const world = quietWorld();
    const near = spawnPickup(world, 'coin', 1200 + 80, 1200, 1);
    const far = spawnPickup(world, 'coin', 1200 + 200, 1200, 1);
    run(world, 6);
    expect(near.x).toBeLessThan(1280 - 20);
    expect(far.x).toBe(1400);
    const events = run(world, 30);
    expect(ofType(events, 'pickupTaken')).toHaveLength(1);
  });

  test('coins sink after a while; the chests of the map wait for ever', () => {
    const world = quietWorld(undefined, 1, { sessionTimeSec: 180, spawnIntervalSec: 3 });
    spawnPickup(world, 'coin', 300, 300, 1);
    spawnPickup(world, 'chest', 400, 300).ttl = Infinity;
    run(world, world.config.pickups.coinTtl * STEPS + 1);
    expect(world.pickups.map((p) => p.kind)).toEqual(['chest']);
  });

  test('a level mends a little of the hull', () => {
    const world = quietWorld();
    world.player.hp = 50;
    spawnPickup(world, 'coin', 1200, 1210, xpForLevel(world.config, 0));
    const events = run(world, 1);
    expect(world.player.hp).toBe(50 + world.config.xp.healOnLevel);
    expect(ofType(events, 'healed')[0]).toMatchObject({ amount: world.config.xp.healOnLevel, source: 'card' });
  });
});

describe('choosing a card', () => {
  test('three different cards are laid out and the world stands still until one is taken', () => {
    const world = quietWorld();
    const enemy = addEnemy(world, 'shooter', 1200, 700);
    run(world, 30, { forward: true });
    world.progress.owed.push('level');
    const opened = run(world, 1, { forward: true });
    const choice = ofType(opened, 'choiceOpened')[0]!;
    expect(choice.reason).toBe('level');
    expect(new Set(choice.options).size).toBe(3);
    for (const id of choice.options) expect(UPGRADE_IDS as readonly string[]).toContain(id);
    expect(world.phase).toBe('choosing');

    const frozen = { tick: world.tick, px: world.player.y, ex: enemy.y, cooldown: enemy.cooldowns.front, speed: world.player.speed };
    const during = run(world, 600, { forward: true, fireFront: true, ability: true });
    expect(during).toEqual([]);
    expect({ tick: world.tick, px: world.player.y, ex: enemy.y, cooldown: enemy.cooldowns.front, speed: world.player.speed }).toEqual(frozen);
    // Ten seconds of reading cost no match time.
    expect(world.phase).toBe('choosing');
  });

  test('a card cannot be taken in the first moments: a held button must not pick blind', () => {
    const world = quietWorld();
    world.progress.owed.push('level');
    run(world, 1);
    const lock = world.config.xp.choiceLockSteps;
    expect(run(world, lock, { choose: 1 })).toEqual([]);
    expect(world.phase).toBe('choosing');
    const options = world.choice!.options;
    const events = run(world, 1, { choose: 1 });
    expect(ofType(events, 'upgradeChosen')).toEqual([{ type: 'upgradeChosen', id: options[1]!, level: 1 }]);
    expect(world.phase).toBe('running');
    expect(world.choice).toBeNull();
    expect(world.tally.cards).toEqual([options[1]!]);
  });

  test('answers that are not a card on the table are ignored', () => {
    const world = quietWorld();
    openChoice(world);
    for (const choose of [3, -1, 1.5, Number.NaN, null, undefined]) {
      stepWorld(world, { ...EMPTY_INPUT, choose });
      expect(world.phase).toBe('choosing');
    }
    stepWorld(world, { ...EMPTY_INPUT, choose: 2 });
    expect(world.phase).toBe('running');
  });

  test('two levels at once are two choices in a row, each with its own pause', () => {
    const world = quietWorld();
    spawnPickup(world, 'coin', 1200, 1210, xpForLevel(world.config, 0) + xpForLevel(world.config, 1));
    run(world, 1);
    expect(world.progress.level).toBe(2);
    run(world, world.config.xp.choiceLockSteps);
    const second = run(world, 1, { choose: 0 });
    expect(ofType(second, 'upgradeChosen')).toHaveLength(1);
    expect(ofType(second, 'choiceOpened')).toHaveLength(1);
    expect(world.phase).toBe('choosing');
    expect(run(world, 5, { choose: 0 })).toEqual([]); // the lock of the second choice
    run(world, world.config.xp.choiceLockSteps, { choose: 0 });
    expect(world.phase).toBe('running');
    expect(world.tally.cards).toHaveLength(2);
  });

  test('a card that is at its top level is not offered again; fillers stand in at the end', () => {
    const world = quietWorld();
    const max = world.config.upgrades.maxLevel;
    upgrade(world, Object.fromEntries(UPGRADE_IDS.filter((id) => id !== 'sails').map((id) => [id, max])));
    world.progress.owed.push('level');
    expect(ofType(run(world, 1), 'choiceOpened')[0]!.options).toEqual(['sails', 'patchUp', 'bounty']);
    upgrade(world, { sails: max });
    run(world, world.config.xp.choiceLockSteps);
    world.player.hp = 40;
    let events = run(world, 1, { choose: 1 });
    expect(ofType(events, 'upgradeChosen')[0]).toMatchObject({ id: 'patchUp', level: 0 });
    expect(world.player.hp).toBe(40 + world.config.upgrades.patchUp.heal);
    openChoice(world);
    expect(world.choice!.options).toEqual(['patchUp', 'bounty']);
    events = run(world, 1, { choose: 1 });
    expect(world.score).toBe(world.config.upgrades.bounty.score);
    expect(ofType(events, 'scored')[0]).toMatchObject({ reason: 'bounty', multiplier: 1 });
  });

  test('the cards of a seed are always the same', () => {
    const deal = (seed: number) => {
      const world = quietWorld(undefined, seed);
      world.progress.owed.push('level', 'level');
      const first = ofType(run(world, 1), 'choiceOpened')[0]!.options;
      run(world, world.config.xp.choiceLockSteps);
      return [first, ofType(run(world, 1, { choose: 0 }), 'choiceOpened')[0]!.options];
    };
    expect(deal(7)).toEqual(deal(7));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => deal(seed)[0]!.join())).size).toBeGreaterThan(3);
  });
});

describe('what each card does', () => {
  const take = (id: (typeof UPGRADE_IDS)[number], times = 1) => {
    const world = quietWorld();
    for (let i = 0; i < times; i++) {
      openChoice(world, [id, 'patchUp', 'bounty']);
      run(world, 1, { choose: 0 });
    }
    expect(world.upgrades[id]).toBe(times);
    return world;
  };
  const bowShots = (world: World) => {
    run(world, 1, { fireFront: true });
    return world.projectiles.filter((s) => s.weapon === 'front');
  };

  test('twin bow: two balls side by side, then a fan of three, each lighter than the single one', () => {
    const one = bowShots(quietWorld());
    expect(one).toHaveLength(1);
    const two = bowShots(take('twinBow'));
    expect(two).toHaveLength(2);
    expect(two[0]!.vx).toBeCloseTo(two[1]!.vx, 9);
    expect(Math.abs(two[0]!.x - two[1]!.x)).toBeCloseTo(12, 6);
    const three = bowShots(take('twinBow', 2));
    expect(three).toHaveLength(3);
    expect(new Set(three.map((s) => s.vx.toFixed(3))).size).toBe(3);
    // More lead in the air at every level, never more per ball.
    const total = (shots: typeof one) => shots.reduce((sum, s) => sum + s.damage, 0);
    expect(total(two)).toBeGreaterThan(total(one));
    expect(total(three)).toBeGreaterThan(total(two));
    expect(total(bowShots(take('twinBow', 3)))).toBeGreaterThan(total(three));
    expect(two[0]!.damage).toBeLessThan(one[0]!.damage);
  });

  test('fast reload shortens every gun, the wait that is running included', () => {
    const world = quietWorld();
    run(world, 1, { fireFront: true, fireLeft: true });
    openChoice(world, ['fastReload', 'patchUp', 'bounty']);
    run(world, 1, { choose: 0 });
    const factor = world.config.upgrades.fastReload.cooldown[1]!;
    expect(world.build.frontCooldown).toBeCloseTo(world.config.player.front.cooldown * factor, 9);
    expect(world.build.sideCooldown).toBeCloseTo(world.config.player.broadside.cooldown * factor, 9);
    expect(world.player.cooldowns.left).toBeLessThanOrEqual(world.build.sideCooldown);
  });

  test('full battery adds a gun to each side without making the ship longer', () => {
    const world = take('fullBattery', 3);
    run(world, 1, { fireRight: true });
    const shots = world.projectiles.filter((s) => s.weapon === 'right');
    expect(shots).toHaveLength(world.config.player.broadside.count + 3);
    const along = shots.map((s) => s.y);
    expect(Math.max(...along) - Math.min(...along)).toBeLessThanOrEqual(56 + 1e-6);
  });

  test('hull: more hull points, and some of them at once', () => {
    const world = quietWorld();
    world.player.hp = 60;
    openChoice(world, ['hull', 'patchUp', 'bounty']);
    run(world, 1, { choose: 0 });
    expect(world.player.maxHp).toBe(125);
    expect(world.player.hp).toBe(60 + world.config.upgrades.hull.heal);
  });

  test('sails: faster and handier', () => {
    const plain = quietWorld();
    const fast = take('sails', 3);
    run(plain, 240, { forward: true, turnLeft: true });
    run(fast, 240, { forward: true, turnLeft: true });
    expect(fast.player.speed).toBeCloseTo(plain.config.player.maxSpeed * 1.24, 3);
    expect(plain.player.speed).toBeCloseTo(plain.config.player.maxSpeed, 3);
  });

  test('ram: the dash comes back sooner and hits harder', () => {
    const world = take('ram');
    expect(world.build.dashCooldown).toBeCloseTo(world.config.player.dash.cooldown * 0.82, 9);
    const shooter = addDummy(world, 'shooter', 1200, 1200 - 90);
    run(world, 40, { ability: true });
    expect(shooter.alive).toBe(false); // 45 + 20 is more than its 60
  });

  test('trail barrels: the dash leaves barrels that only enemy hulls set off, to the player\'s credit', () => {
    const world = take('trailBarrel', 2);
    const events = run(world, 31, { ability: true });
    const dropped = ofType(events, 'barrelDropped');
    expect(dropped).toHaveLength(2);
    expect(world.barrels.every((b) => b.trail && b.byPlayer)).toBe(true);
    // Behind the ship, and apart.
    expect(dropped[0]!.y).toBeGreaterThan(world.player.y);
    expect(Math.abs(dropped[0]!.y - dropped[1]!.y)).toBeGreaterThan(40);
    // The player's own hull never sets them off: sail back over them.
    world.player.x = dropped[0]!.x;
    world.player.y = dropped[0]!.y;
    expect(ofType(run(world, 60), 'explosion')).toHaveLength(0);
    const hp = world.player.hp;
    const chaser = addDummy(world, 'chaser', dropped[1]!.x + 20, dropped[1]!.y);
    world.player.x = dropped[1]!.x - 60;
    const blast = run(world, 30);
    expect(ofType(blast, 'explosion')[0]).toMatchObject({ source: 'barrel', byPlayer: true });
    expect(chaser.alive).toBe(false);
    expect(world.tally.sunkBy.barrel).toBe(1);
    expect(world.player.hp).toBe(hp);
  });

  test('trail barrels sink after a while and are never more than a handful', () => {
    const world = take('trailBarrel', 3);
    world.build = { ...world.build, dashCooldown: 0.6 };
    run(world, 60 * 6, { ability: true, forward: true });
    expect(world.barrels.length).toBeLessThanOrEqual(world.config.barrel.maxTrail);
    run(world, world.config.barrel.trailLife * STEPS + 60);
    expect(world.barrels).toHaveLength(0);
  });

  test('magnet: coins come from further away', () => {
    const world = take('magnet', 3);
    const coin = spawnPickup(world, 'coin', 1200 + 250, 1200, 1);
    run(world, 10);
    expect(coin.x).toBeLessThan(1450);
  });

  test('carpenter: the hull mends itself, but only after some seconds without a hit', () => {
    const world = take('carpenter', 2);
    damagePlayer(world, 50, 0, 0, 'enemy');
    const quiet = world.config.upgrades.carpenter.quietSec;
    run(world, quiet * STEPS - 2);
    expect(world.player.hp).toBe(50);
    run(world, 5 * STEPS);
    expect(world.player.hp).toBeGreaterThanOrEqual(54);
    expect(world.player.hp).toBeLessThanOrEqual(56);
    damagePlayer(world, 1, 0, 0, 'enemy');
    const hp = world.player.hp;
    run(world, quiet * STEPS - 2);
    expect(world.player.hp).toBe(hp);
  });

  test('hot shot: a hit starts a fire that goes on biting, and what it sinks is the player\'s', () => {
    const world = take('hotShot');
    (world.config.shooter as { maxHp: number }).maxHp = 26;
    const shooter = addDummy(world, 'shooter', 1200, 1200 - 150);
    const events = run(world, 1, { fireFront: true });
    expect(events.length).toBeGreaterThan(0);
    const all = [...events, ...run(world, 4 * STEPS)];
    const hits = ofType(all, 'shipHit').filter((e) => e.shipId === shooter.id);
    expect(hits[0]).toMatchObject({ cause: 'cannon', damage: 20 });
    expect(hits.slice(1).every((e) => e.cause === 'burn' && e.damage === 2)).toBe(true);
    expect(hits.length).toBe(4); // 20 + 2 + 2 + 2 = 26
    expect(ofType(all, 'destroyed')[0]).toMatchObject({ byPlayer: true, cause: 'burn' });
    expect(world.score).toBe(world.config.score.values.shooter);
  });

  test('a fire burns out', () => {
    const world = take('hotShot');
    const shooter = addDummy(world, 'shooter', 1200, 1200 - 150);
    run(world, 1, { fireFront: true });
    run(world, 6 * STEPS);
    // 3 seconds at 4 a second, bitten off twice a second.
    expect(shooter.hp).toBe(60 - 20 - 12);
    expect(shooter.burn).toBeUndefined();
  });
});

describe('crates', () => {
  const withCrate = (kind: 'repair' | 'rapid' | 'shield' | 'magnet') => {
    const world = quietWorld();
    world.player.hp = 50;
    spawnPickup(world, kind, 1200, 1210);
    return { world, events: run(world, 1) };
  };

  test('repair: hull points at once, never above the maximum', () => {
    const { world, events } = withCrate('repair');
    expect(world.player.hp).toBe(50 + world.config.pickups.repair);
    expect(ofType(events, 'healed')[0]).toMatchObject({ amount: world.config.pickups.repair, source: 'crate' });
    world.player.hp = 95;
    spawnPickup(world, 'repair', world.player.x, world.player.y);
    run(world, 1);
    expect(world.player.hp).toBe(100);
  });

  test('dry powder: every gun reloads twice as fast for a few seconds', () => {
    const count = (world: World, steps: number) => ofType(run(world, steps, { fireFront: true }), 'fired').length;
    const { world, events } = withCrate('rapid');
    expect(ofType(events, 'effectStarted')[0]).toMatchObject({ effect: 'rapid', sec: world.config.pickups.rapid.duration });
    const plain = quietWorld();
    const fast = count(world, 7 * STEPS);
    const slow = count(plain, 7 * STEPS);
    expect(fast).toBeGreaterThanOrEqual(slow * 2 - 2);
    const tail = run(world, 2 * STEPS);
    expect(ofType(tail, 'effectEnded')).toEqual([{ type: 'effectEnded', effect: 'rapid' }]);
    expect(count(world, 7 * STEPS)).toBeLessThanOrEqual(slow + 1);
  });

  test('iron plates: take the next hits instead of the hull, and the chain of sinkings holds', () => {
    const { world } = withCrate('shield');
    world.combo = { count: 4, multiplier: 3, left: 99 };
    drainEvents(world);
    damagePlayer(world, 30, 0, 0, 'enemy');
    expect(world.player.hp).toBe(50);
    expect(world.combo.count).toBe(4);
    expect(ofType(drainEvents(world), 'shieldHit')[0]).toMatchObject({ absorbed: 30, left: 10 });
    damagePlayer(world, 30, 0, 0, 'enemy');
    const events = drainEvents(world);
    // The plates break; what they could not take reaches the hull.
    expect(world.player.hp).toBe(30);
    expect(ofType(events, 'effectEnded')).toEqual([{ type: 'effectEnded', effect: 'shield' }]);
    expect(world.combo.count).toBe(2);
    expect(world.effects.shield).toBe(0);
  });

  test('iron plates rust away when they are not used', () => {
    const { world } = withCrate('shield');
    const events = run(world, world.config.pickups.shield.duration * STEPS + 1);
    expect(ofType(events, 'effectEnded')).toEqual([{ type: 'effectEnded', effect: 'shield' }]);
    damagePlayer(world, 10, 0, 0, 'enemy');
    expect(world.player.hp).toBe(40);
  });

  test('the magnet crate brings in every coin on the screen', () => {
    const { world } = withCrate('magnet');
    const coin = spawnPickup(world, 'coin', 1200 + 600, 1200, 2);
    run(world, 150);
    expect(world.pickups).not.toContain(coin);
    expect(world.progress.xp).toBe(2);
  });

  test('crates sink after a while', () => {
    const world = quietWorld();
    spawnPickup(world, 'rapid', 300, 300);
    run(world, world.config.pickups.crateTtl * STEPS + 1);
    expect(world.pickups).toHaveLength(0);
  });

  test('a hull below half makes the repair crate likelier', () => {
    const share = (hp: number) => {
      const world = quietWorld(undefined, 5);
      world.player.hp = hp;
      let repairs = 0;
      for (let i = 0; i < 2000; i++) if (dropCrate(world, 300, 300).kind === 'repair') repairs++;
      return repairs / 2000;
    };
    expect(share(100)).toBeGreaterThan(0.25);
    expect(share(100)).toBeLessThan(0.35);
    expect(share(40)).toBeGreaterThan(0.5);
  });

  test('a chest is points and a card that costs no coins', () => {
    const world = quietWorld();
    spawnPickup(world, 'chest', 1200, 1210);
    const events = run(world, 1);
    expect(world.score).toBe(world.config.score.chest);
    expect(ofType(events, 'choiceOpened')[0]!.reason).toBe('chest');
    expect(world.progress.level).toBe(0);
    expect(world.tally.chests).toBe(1);
  });

  test('things thrown onto a beach land in the water beside it', () => {
    const world = quietWorld({ width: 2400, height: 2400, margin: 8, islands: [{ id: 'a', x: 500, y: 500, width: 200, height: 200, cornerRadius: 50, look: 'sand' }], playerSpawn: { x: 1200, y: 1200, heading: NORTH } });
    const pickup = spawnPickup(world, 'repair', 600, 600);
    expect(Math.max(Math.abs(pickup.x - 600), Math.abs(pickup.y - 600))).toBeGreaterThanOrEqual(100);
    const corner = spawnPickup(world, 'coin', -50, 5000, 1);
    expect(corner.x).toBeGreaterThan(0);
    expect(corner.y).toBeLessThan(2400);
  });
});

describe('help for thumbs', () => {
  const shot = (assist: boolean, off: number, far = 300) => {
    const world = quietWorld();
    const target = addDummy(world, 'shooter', 1200 + Math.cos(NORTH + off) * far, 1200 + Math.sin(NORTH + off) * far);
    const events = run(world, 60, { fireFront: true, assist });
    return { angle: ofType(events, 'fired')[0]!.angle, hit: target.hp < target.maxHp, world };
  };

  test('a shot that would pass just beside an enemy is turned onto it', () => {
    expect(shot(false, 0.09).hit).toBe(false);
    const helped = shot(true, 0.09);
    expect(helped.hit).toBe(true);
    // Measured from the muzzle, which is ahead of the middle of the ship: a little more than 0.09.
    expect(helped.angle).toBeGreaterThan(NORTH + 0.09);
    expect(helped.angle).toBeLessThanOrEqual(NORTH + helped.world.config.player.aimAssist.bowNudge);
    // The ship itself is never turned.
    expect(helped.world.player.heading).toBe(NORTH);
  });

  test('the help is small: a bad aim stays a miss', () => {
    const { bowCone, bowNudge } = quietWorld().config.player.aimAssist;
    const wide = shot(true, bowCone - 0.03, 450);
    expect(wide.angle).toBeCloseTo(NORTH + bowNudge, 6);
    expect(wide.hit).toBe(false);
    expect(shot(true, bowCone + 0.05, 450).angle).toBe(NORTH);
  });

  test('broadsides get it too, and keyboards do not', () => {
    const fire = (assist: boolean) => {
      const world = quietWorld();
      const off = 0.1;
      addDummy(world, 'shooter', 1200 + Math.cos(0 + off) * 250, 1200 + Math.sin(0 + off) * 250);
      return ofType(run(world, 1, { fireRight: true, assist }), 'fired')[0]!.angle;
    };
    expect(fire(false)).toBeCloseTo(0, 9);
    expect(fire(true)).toBeGreaterThan(0.05);
  });
});

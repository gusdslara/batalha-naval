import { describe, expect, test } from 'bun:test';
import { spawnProjectile } from '../combat';
import { lob } from '../enemies';
import type { Ship, World } from '../types';
import { addDummy, addEnemy, island, ofType, quietWorld, run, runUntil, sea } from './helpers';

const STEPS = 60;
const immortal = (world: World) => Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the chaser\'s run', () => {
  /** A chaser bow-on to the player, a little outside the distance at which it commits. */
  const lineUp = (world: World, distance = 260): Ship => addEnemy(world, 'chaser', 1200, 1200 - distance);

  test('close and bow-on, it commits: faster than the player, and says so', () => {
    const world = quietWorld();
    const chaser = lineUp(world);
    const { hit } = runUntil(world, 'chaserCharge');
    const { charge, maxSpeed } = world.config.chaser;
    expect(hit.shipId).toBe(chaser.id);
    expect(far(chaser, world.player)).toBeLessThanOrEqual(charge.range + 3);
    expect(far(chaser, world.player)).toBeGreaterThan(charge.range - 10);
    run(world, 30);
    expect(chaser.speed).toBeGreaterThan(world.config.player.maxSpeed);
    expect(chaser.speed).toBeLessThanOrEqual(maxSpeed * charge.speedFactor + 1e-6);
  });

  test('a ship that just sits there is hit: the run is a threat, not a show', () => {
    const world = quietWorld();
    lineUp(world);
    const { events } = runUntil(world, 'chaserRammed');
    expect(ofType(events, 'chaserCharge')).toHaveLength(1);
    expect(world.player.hp).toBe(100 - world.config.chaser.collisionDamage);
  });

  test('sidestepped into a shore, it blows up there, and that is the player\'s sinking', () => {
    const world = quietWorld(sea([island('rock', 1200, 1316)]));
    world.objectives = [];
    const chaser = lineUp(world);
    runUntil(world, 'chaserCharge');
    // The dodge, made by hand: the ship is suddenly on the far side of the island it had at its back.
    world.player.y = 1470;
    const { hit, events } = runUntil(world, 'explosion');
    expect(hit).toMatchObject({ source: 'chaser', byPlayer: true, radius: world.config.chaser.charge.blastRadius });
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: chaser.id, byPlayer: true, cause: 'crash' });
    expect(world.score).toBe(world.config.score.values.chaser);
    expect(world.tally.sunkBy.crash).toBe(1);
    expect(world.player.hp).toBe(100);
  });

  test('missing in open water tires it out: slow for a moment, then it hunts again', () => {
    const world = quietWorld();
    const chaser = lineUp(world);
    runUntil(world, 'chaserCharge');
    world.player.x += 700;
    const { steps } = runUntil(world, 'chaserTired');
    const { charge, maxSpeed } = world.config.chaser;
    expect(steps).toBe(Math.round(charge.duration * STEPS));
    expect(chaser.charge?.phase).toBe('rest');
    run(world, Math.round(charge.rest * STEPS) - 2);
    expect(chaser.speed).toBeLessThan(maxSpeed * (charge.restSpeedFactor + 0.2));
    expect(chaser.charge?.phase).toBe('rest');
    run(world, 3);
    expect(chaser.charge).toBeUndefined();
    run(world, 120);
    expect(chaser.speed).toBeGreaterThan(maxSpeed * 0.8);
  });

  test('run into another enemy, it goes off there and hurts it', () => {
    const world = quietWorld();
    world.objectives = [];
    const chaser = lineUp(world);
    runUntil(world, 'chaserCharge');
    const shooter = addDummy(world, 'shooter', chaser.x, chaser.y + 60);
    const { events } = runUntil(world, 'explosion');
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: chaser.id, cause: 'crash', byPlayer: true });
    expect(shooter.hp).toBe(shooter.maxHp - world.config.chaser.charge.blastDamage);
    expect(world.score).toBe(world.config.score.values.chaser);
  });

  test('it never commits from far away or with an island in between', () => {
    const open = quietWorld();
    addDummy(open, 'chaser', 1200, 1200 - 400);
    expect(ofType(run(open, 300), 'chaserCharge')).toHaveLength(0);
    const hidden = quietWorld(sea([island('rock', 1200, 1040, { width: 160, height: 60, cornerRadius: 30 })]));
    addDummy(hidden, 'chaser', 1200, 1200 - 300);
    expect(ofType(run(hidden, 300), 'chaserCharge')).toHaveLength(0);
  });
});

describe('the sloop', () => {
  test('circles instead of closing, and warns before each broadside of two', () => {
    const world = quietWorld();
    immortal(world);
    const sloop = addEnemy(world, 'sloop', 1200, 1200 - 420);
    const { sloop: cfg } = world.config;
    const { events, hit } = runUntil(world, 'fired', {}, 1800);
    const aims = ofType(events, 'aiming').filter((e) => e.shipId === sloop.id);
    expect(aims.length).toBeGreaterThanOrEqual(1);
    expect(aims.at(-1)).toMatchObject({ kind: 'sloop', sec: cfg.windup });
    // The warning comes a full windup before the shot.
    const aimStep = events.lastIndexOf(aims.at(-1)!);
    const fireStep = events.indexOf(hit);
    expect(fireStep).toBeGreaterThan(aimStep);
    expect(hit).toMatchObject({ kind: 'sloop', weapon: 'enemy' });
    const shots = world.projectiles.filter((s) => s.ownerId === sloop.id);
    expect(shots).toHaveLength(cfg.weapon.count);
    // Fired from the side: the balls fly across the hull, at the player.
    const across = Math.abs(Math.cos(hit.angle - sloop.heading));
    expect(across).toBeLessThan(0.05);
    const toPlayer = Math.atan2(world.player.y - sloop.y, world.player.x - sloop.x);
    expect(Math.abs(Math.atan2(Math.sin(hit.angle - toPlayer), Math.cos(hit.angle - toPlayer)))).toBeLessThanOrEqual(cfg.aimTolerance * 2 + 0.05);
    expect(far(sloop, world.player)).toBeLessThanOrEqual(cfg.attackRange);
  });

  test('the time from warning to shot is the windup, every time', () => {
    const world = quietWorld();
    immortal(world);
    const sloop = addEnemy(world, 'sloop', 1200, 1200 - 300);
    let aimedAt = -1;
    const waits: number[] = [];
    for (let step = 0; step < 60 * 40; step++) {
      for (const e of run(world, 1)) {
        if (e.type === 'aiming' && e.shipId === sloop.id) aimedAt = step;
        if (e.type === 'fired' && e.shipId === sloop.id) waits.push(step - aimedAt);
      }
    }
    expect(waits.length).toBeGreaterThanOrEqual(5);
    // An aim that is broken off starts again from the top, so no shot comes sooner than this.
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(Math.round(world.config.sloop.windup * STEPS) - 1);
  });

  test('it keeps its distance: most of the time it is nearer its circle than the player', () => {
    const world = quietWorld();
    immortal(world);
    const sloop = addEnemy(world, 'sloop', 1200, 1200 - 500);
    run(world, 60 * 6);
    let near = 0;
    for (let i = 0; i < 600; i++) {
      run(world, 1);
      if (Math.abs(far(sloop, world.player) - world.config.sloop.orbitRange) < 90) near++;
    }
    expect(near).toBeGreaterThan(480);
    expect(sloop.speed).toBeGreaterThan(world.config.sloop.maxSpeed * 0.6);
  });
});

describe('the mortar boat', () => {
  test('lobs a bomb at where the ship is heading; everybody sees where and when it lands', () => {
    const world = quietWorld();
    const mortar = addEnemy(world, 'mortar', 1200, 1200 - 400);
    const { mortar: cfg } = world.config;
    const { hit, steps } = runUntil(world, 'lobbed');
    expect(steps).toBeGreaterThanOrEqual(80); // never the moment it appears
    expect(hit).toMatchObject({ source: 'mortar', radius: cfg.shell.radius, flightSec: cfg.shell.flightSec });
    expect(far(hit, world.player)).toBeLessThan(1); // the ship lies still: the bomb is for where it is
    expect(far({ x: hit.fromX, y: hit.fromY }, mortar)).toBeLessThan(3);
    const landing = runUntil(world, 'shellLanded');
    expect(landing.steps).toBe(Math.round(cfg.shell.flightSec * STEPS));
    expect(landing.hit).toMatchObject({ hits: 1 });
    expect(world.player.hp).toBe(100 - cfg.shell.damage);
    expect(ofType(landing.events, 'shipHit')[0]).toMatchObject({ cause: 'shell' });
  });

  test('a ship under way is led, but only in part: the one that keeps sailing leaves the bomb astern', () => {
    const world = quietWorld();
    addDummy(world, 'mortar', 1200, 1200 - 420).cooldowns.front = 1;
    run(world, 30, { forward: true });
    const { hit } = runUntil(world, 'lobbed', { forward: true });
    const ahead = world.player.y - hit.y;
    const { mortar: cfg, player } = world.config;
    expect(ahead).toBeCloseTo(world.player.speed * cfg.shell.flightSec * cfg.lead, 0);
    expect(ahead).toBeLessThan(player.maxSpeed * cfg.shell.flightSec);
    // The mortar punishes ships that dawdle, not ships that sail.
    const landing = runUntil(world, 'shellLanded', { forward: true });
    expect(landing.hit.hits).toBe(0);
    expect(world.player.hp).toBe(100);
  });

  test('it needs no line of sight, but it cannot hit what is alongside', () => {
    const behind = quietWorld(sea([island('rock', 1200, 1000)]));
    addDummy(behind, 'mortar', 1200, 1200 - 420).cooldowns.front = 0.5;
    expect(runUntil(behind, 'lobbed').steps).toBeLessThan(60);
    const close = quietWorld();
    addDummy(close, 'mortar', 1200, 1200 - (close.config.mortar.minRange - 20));
    expect(ofType(run(close, 600), 'lobbed')).toHaveLength(0);
    const out = quietWorld();
    addDummy(out, 'mortar', 1200, 1200 - (out.config.mortar.maxRange + 30));
    expect(ofType(run(out, 600), 'lobbed')).toHaveLength(0);
  });

  test('its own bombs spare it and hit its friends', () => {
    const world = quietWorld();
    immortal(world);
    const mortar = addDummy(world, 'mortar', 1200, 1200 - 220);
    const chaser = addDummy(world, 'chaser', 1200 + 30, 1200 - 40);
    (world.config.chaser as { maxHp: number }).maxHp = 500;
    chaser.hp = 500;
    world.player.hp = 1e6;
    mortar.cooldowns.front = 0.1;
    // Aimed by hand at a point that covers the mortar itself and the chaser.
    lob(world, 'mortar', mortar.id, mortar.x, mortar.y, mortar.x, mortar.y + 10, { ...world.config.mortar.shell, radius: 250 });
    run(world, Math.round(world.config.mortar.shell.flightSec * STEPS) + 1);
    expect(mortar.hp).toBe(mortar.maxHp);
    expect(chaser.hp).toBe(500 - world.config.mortar.shell.damage);
  });
});

describe('the galleon', () => {
  test('a wide broadside after a long aim, and volleys of bombs in between', () => {
    const world = quietWorld();
    immortal(world);
    const galleon = addEnemy(world, 'galleon', 1200, 1200 - 420);
    const { galleon: cfg } = world.config;
    const events = run(world, 60 * 30);
    const mine = <T extends { shipId: number }>(list: T[]) => list.filter((e) => e.shipId === galleon.id);
    const shots = mine(ofType(events, 'fired'));
    const aims = mine(ofType(events, 'aiming'));
    expect(shots.length).toBeGreaterThanOrEqual(4);
    expect(aims.length).toBeGreaterThanOrEqual(shots.length);
    expect(aims[0]).toMatchObject({ kind: 'galleon', sec: cfg.windup });
    const volleys = ofType(events, 'lobbed').filter((e) => e.source === 'galleon');
    expect(volleys.length % cfg.volley).toBe(0);
    expect(volleys.length).toBeGreaterThanOrEqual(cfg.volley * 2);
    // One bomb on the ship's course, the others around it.
    const first = volleys.slice(0, cfg.volley);
    expect(far(first[1]!, first[0]!)).toBeCloseTo(cfg.volleySpread, 3);
    expect(far(first[2]!, first[0]!)).toBeCloseTo(cfg.volleySpread, 3);
  });

  test('its broadside is four balls from the side that faces the player', () => {
    const world = quietWorld();
    immortal(world);
    const galleon = addEnemy(world, 'galleon', 1200, 1200 - 300);
    galleon.cooldowns.left = 1e9;
    runUntil(world, 'fired', {}, 2400);
    expect(world.projectiles.filter((s) => s.ownerId === galleon.id)).toHaveLength(world.config.galleon.weapon.count);
  });

  test('sinking it is the high point: points, a chest, a rain of coins', () => {
    const world = quietWorld();
    world.objectives = [];
    const galleon = addDummy(world, 'galleon', 1200, 1200 - 200);
    galleon.cooldowns.left = 1e9;
    galleon.hp = 20;
    world.director.boss = 'afloat';
    const { events } = runUntil(world, 'bossDefeated', { fireFront: true });
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ kind: 'galleon', byPlayer: true });
    expect(world.score).toBe(world.config.score.values.galleon);
    expect(world.tally.boss).toBe(true);
    expect(world.director.boss as string).toBe('done');
    expect(world.pickups.filter((p) => p.kind === 'chest')).toHaveLength(1);
    expect(world.pickups.filter((p) => p.kind === 'coin').reduce((sum, p) => sum + p.value, 0)).toBe(world.config.xp.values.galleon);
  });
});

describe('enemies and each other', () => {
  test('an enemy ball hits the enemy that sails into it; the wreck is nobody\'s', () => {
    const world = quietWorld();
    const chaser = addDummy(world, 'chaser', 1200, 900);
    chaser.hp = 5;
    spawnProjectile(world, 'enemy', 'enemy', 999, 1200, 700, Math.PI / 2, 400, 2, 8);
    const { events } = runUntil(world, 'destroyed');
    expect(ofType(events, 'shipHit')[0]).toMatchObject({ shipId: chaser.id, cause: 'enemy' });
    expect(ofType(events, 'destroyed')[0]).toMatchObject({ shipId: chaser.id, byPlayer: false, cause: 'enemy' });
    expect(world.score).toBe(0);
    expect(world.player.hp).toBe(100);
    // What it carried still floats: luring enemies into each other pays in coins.
    expect(world.pickups.some((p) => p.kind === 'coin')).toBe(true);
  });

  test('a ball never hits the ship that fired it', () => {
    const world = quietWorld();
    const shooter = addDummy(world, 'shooter', 1200, 900);
    spawnProjectile(world, 'enemy', 'enemy', shooter.id, 1200, 900, Math.PI / 2, 400, 0.2, 8);
    run(world, 20);
    expect(shooter.hp).toBe(shooter.maxHp);
  });

  test('elites are bigger, tougher and hit harder, and look like their kind', () => {
    const world = quietWorld();
    immortal(world);
    const plain = addEnemy(world, 'shooter', 300, 300);
    const elite = addEnemy(world, 'shooter', 1200, 1200 - 250, true);
    const { elite: cfg, shooter } = world.config;
    expect(elite).toMatchObject({ kind: 'shooter', elite: true, maxHp: shooter.maxHp * cfg.hp, hp: shooter.maxHp * cfg.hp });
    expect(elite.radius).toBeGreaterThan(plain.radius);
    plain.cooldowns.front = 1e9;
    runUntil(world, 'fired');
    expect(world.projectiles.find((s) => s.ownerId === elite.id)!.damage).toBe(Math.round(shooter.weapon.damage * cfg.damage));
  });

  test('in the open sea nobody aims from off the screen of an upright phone', () => {
    const aims = (dx: number, dy: number) => {
      const world = quietWorld();
      immortal(world);
      const shooter = addDummy(world, 'shooter', 1200 + dx, 1200 + dy);
      shooter.cooldowns.front = 0.7;
      return ofType(run(world, 240), 'aiming').length;
    };
    // 340 units is inside a shooter's range, but to the side it is beyond the edge of a tall screen, and above or below beyond that of a wide one.
    expect(quietWorld().config.shooter.attackRange).toBeGreaterThan(340);
    expect(aims(340, 0)).toBe(0);
    expect(aims(0, 340)).toBe(0);
    expect(aims(280, 0)).toBeGreaterThan(0);
    expect(aims(0, -280)).toBeGreaterThan(0);
    expect(aims(230, 230)).toBeGreaterThan(0);
  });

  test('the first shot of every kind comes after its warning, never the moment it appears', () => {
    for (const kind of ['shooter', 'sloop', 'galleon'] as const) {
      const world = quietWorld();
      immortal(world);
      const ship = addEnemy(world, kind, 1200 + 200, 1200);
      ship.heading = kind === 'shooter' ? Math.PI : Math.PI / 2;
      const { events, steps } = runUntil(world, 'fired', {}, 2400);
      expect(ofType(events, 'aiming').length).toBeGreaterThanOrEqual(1);
      expect(steps).toBeGreaterThanOrEqual(28);
    }
  });
});

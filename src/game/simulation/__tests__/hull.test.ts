import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { damagePlayer } from '../combat';
import { deckOf, floorAt, IDLE_INPUT, openHoles, seatOf, usable, type Actor, type Manned, type PirateInput } from '../crew';
import { EMPTY_INPUT, type GameEvent, type InputState, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { quietWorld, sea } from './helpers';

function voyage(seed = 1): World {
  const world = createWorld(createVoyageConfig({ arena: sea(), playerMaxHp: 1000 }), seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const seat = (world: World): Actor => seatOf(world.crew!)!;
const deck = (world: World): Manned => world.crew!.decks[0]!;
const pirate = (held: Partial<PirateInput> = {}): InputState => ({ ...EMPTY_INPUT, pirate: { ...IDLE_INPUT, ...held } });
const whats = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'pirate' ? [e.what] : []));

function run(world: World, steps: number, input: InputState = EMPTY_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps && world.phase !== 'ended'; i++) {
    stepWorld(world, input);
    events.push(...drainEvents(world));
  }
  return events;
}
const use = (world: World) => [...run(world, 1, pirate({ use: true })), ...run(world, 1, pirate())];
const hit = (world: World, amount: number) => damagePlayer(world, amount, world.player.x, world.player.y, 'enemy');

/** Mates asleep on the foredeck: only the player's pirate acts. */
function mute(world: World) {
  let n = 0;
  for (const a of world.crew!.actors) {
    if (!a.mind) continue;
    a.mind.wait = a.mind.shy = 1e9;
    a.x = a.prevX = 40 + n * 3;
    a.z = a.prevZ = (n++ - 1) * 5;
    a.y = a.prevY = floorAt(deckOf('player')!, a.x, a.z);
  }
}

function standAt(world: World, x: number, z: number, face = 0): Actor {
  const a = seat(world);
  if (a.mode === 'post') use(world);
  a.x = a.prevX = x;
  a.z = a.prevZ = z;
  a.y = a.prevY = floorAt(deckOf('player')!, x, z);
  a.vx = a.vz = a.vy = 0;
  a.face = a.prevFace = face;
  a.mode = 'walk';
  return a;
}

describe('holes', () => {
  test('a quick battle has no holes, however hard the ship is hit', () => {
    const world = quietWorld();
    damagePlayer(world, 60, world.player.x, world.player.y, 'enemy');
    for (let i = 0; i < 600; i++) stepWorld(world, { ...EMPTY_INPUT, forward: true });
    expect(world.crew).toBeNull();
    expect(world.phase).toBe('running');
  });

  test('enough damage opens one, light hits add up, and there is a limit', () => {
    const world = voyage();
    const { holeEvery, maxHoles } = world.config.crew.hull;
    hit(world, holeEvery - 1);
    expect(deck(world).holes).toHaveLength(0);
    hit(world, 1);
    expect(openHoles(deck(world))).toBe(1);
    expect(whats(drainEvents(world))).toContain('hole');
    hit(world, holeEvery * 20);
    expect(openHoles(deck(world))).toBe(maxHoles);
    expect(new Set(deck(world).holes.map((h) => `${h.x},${h.z}`)).size).toBe(maxHoles);
  });

  test('the same hits open the same holes', () => {
    const [a, b] = [voyage(3), voyage(3)];
    for (const w of [a, b]) for (const n of [30, 9, 40]) hit(w, n);
    expect(deck(a).holes.map((h) => [h.x, h.z])).toEqual(deck(b).holes.map((h) => [h.x, h.z]));
  });
});

describe('water', () => {
  test('comes in through open holes only, faster through more of them', () => {
    const world = voyage();
    mute(world);
    run(world, 300);
    expect(deck(world).water).toBe(0);
    hit(world, world.config.crew.hull.holeEvery);
    run(world, 300);
    const one = deck(world).water;
    expect(one).toBeCloseTo(world.config.crew.hull.leak * 5, 3);
    hit(world, world.config.crew.hull.holeEvery);
    run(world, 300);
    expect(deck(world).water - one).toBeCloseTo(one * 2, 3);
  });

  test('makes the ship slow and stiff', () => {
    const [dry, wet] = [voyage(), voyage()];
    for (const w of [dry, wet]) mute(w);
    deck(wet).water = 0.9;
    const sail = { ...EMPTY_INPUT, forward: true, turnRight: true };
    run(dry, 240, sail);
    run(wet, 240, sail);
    expect(wet.player.speed).toBeLessThan(dry.player.speed * 0.65);
    expect(Math.abs(wet.player.heading - -Math.PI / 2)).toBeLessThan(Math.abs(dry.player.heading - -Math.PI / 2) * 0.85);
  });

  test('a full hull sinks the ship, whatever is left of her planks', () => {
    const world = voyage();
    mute(world);
    hit(world, world.config.crew.hull.holeEvery);
    deck(world).water = 0.995;
    const events = run(world, 600);
    expect(world.player.alive).toBe(false);
    expect(world.player.maxHp).toBe(1000);
    expect(events.some((e) => e.type === 'destroyed' && e.kind === 'player' && e.cause === 'flood')).toBe(true);
    expect(world.endReason).toBe('destroyed');
  });

  test('slows whoever wades through it', () => {
    const [dry, wet] = [voyage(), voyage()];
    const walk = (w: World) => {
      mute(w);
      const a = standAt(w, -12, 6);
      const h = w.player.heading;
      run(w, 60, pirate({ moveX: Math.cos(h), moveY: Math.sin(h) }));
      return a.x;
    };
    deck(wet).water = 0.6;
    expect(walk(wet) + 12).toBeLessThan((walk(dry) + 12) * 0.8);
  });
});

describe('a plank and a hammer', () => {
  test('the context button next to a hole patches it; the leak stops', () => {
    const world = voyage();
    mute(world);
    hit(world, world.config.crew.hull.holeEvery);
    const hole = deck(world).holes[0]!;
    const a = standAt(world, hole.x, hole.z - Math.sign(hole.z) * 3);
    expect(usable(world, world.crew!, a)).toMatchObject({ what: 'patch', post: hole.id });
    use(world);
    expect(a.task).toMatchObject({ what: 'patch' });
    const events = run(world, Math.ceil(world.config.crew.hull.patchSec * 60) + 2, pirate());
    expect(whats(events).filter((w) => w === 'hammer').length).toBeGreaterThanOrEqual(4);
    expect(whats(events)).toContain('patched');
    expect(hole.open).toBe(false);
    expect(a.task).toBeNull();
    const level = deck(world).water;
    run(world, 120);
    expect(deck(world).water).toBe(level);
    expect(usable(world, world.crew!, a)?.what).not.toBe('patch');
  });

  test('walking away lets go of the hammer; what is nailed on stays', () => {
    const world = voyage();
    mute(world);
    hit(world, world.config.crew.hull.holeEvery);
    const hole = deck(world).holes[0]!;
    const a = standAt(world, hole.x, hole.z - Math.sign(hole.z) * 3);
    use(world);
    run(world, 60, pirate());
    const done = hole.work;
    expect(done).toBeGreaterThan(0.3);
    const before = a.x;
    run(world, 30, pirate({ moveX: 0, moveY: 1 }));
    expect(a.task).toBeNull();
    expect(hole.open).toBe(true);
    expect(hole.work).toBe(done);
    expect(Math.hypot(a.x - before, 0) + Math.abs(a.vx) + Math.abs(a.vz)).toBeGreaterThan(0.5);
  });

  test('a pirate that hammers does not walk', () => {
    const world = voyage();
    mute(world);
    hit(world, world.config.crew.hull.holeEvery);
    const hole = deck(world).holes[0]!;
    const a = standAt(world, hole.x, hole.z - Math.sign(hole.z) * 3);
    use(world);
    const [x, z] = [a.x, a.z];
    run(world, 40, pirate({ moveX: 0.2, moveY: 0 }));
    expect([a.x, a.z]).toEqual([x, z]);
    expect(a.task).not.toBeNull();
  });
});

describe('a bucket', () => {
  const flooded = (level = 0.2) => {
    const world = voyage();
    mute(world);
    deck(world).water = level;
    return world;
  };
  const [hx, hz] = createVoyageConfig().crew.hull.hatch;

  test('is filled at the hatch and emptied over the rail: the water is gone', () => {
    const world = flooded();
    const { bucket, scoopSec, throwSec } = world.config.crew.hull;
    const a = standAt(world, hx - 3, hz);
    expect(usable(world, world.crew!, a)?.what).toBe('scoop');
    const scoop = use(world);
    expect(whats(scoop)).toContain('scoop');
    run(world, Math.ceil(scoopSec * 60) + 1, pirate());
    expect(a.carry).toBe(true);
    expect(deck(world).water).toBeCloseTo(0.2 - bucket, 6);
    expect(usable(world, world.crew!, a)?.what).toBe('throw');
    // To the starboard rail, facing out.
    standAt(world, 4, 14, Math.PI / 2);
    a.carry = true;
    const thrown = use(world);
    expect(whats(thrown)).toContain('throw');
    expect(a.carry).toBe(false);
    run(world, Math.ceil(throwSec * 60) + 1, pirate());
    expect(a.task).toBeNull();
    expect(deck(world).water).toBeCloseTo(0.2 - bucket, 6);
  });

  test('emptied in the middle of the deck, most of it runs back into the hold', () => {
    const world = flooded();
    const { bucket, spill, scoopSec } = world.config.crew.hull;
    const a = standAt(world, hx - 3, hz);
    use(world);
    run(world, Math.ceil(scoopSec * 60) + 1, pirate());
    expect(a.carry).toBe(true);
    const poured = use(world);
    expect(whats(poured)).toContain('pour');
    expect(deck(world).water).toBeCloseTo(0.2 - bucket + bucket * spill, 6);
  });

  test('there is nothing to scoop from a dry hold, and far from the hatch only when the deck is awash', () => {
    const dry = flooded(0);
    expect(usable(dry, dry.crew!, standAt(dry, hx - 3, hz))).toBeNull();
    const damp = flooded(0.1);
    expect(usable(damp, damp.crew!, standAt(damp, -12, 8))).toBeNull();
    const awash = flooded(0.5);
    expect(usable(awash, awash.crew!, standAt(awash, -12, 8))?.what).toBe('scoop');
  });

  test('in a mate\'s face it soaks the mate, who stops dawdling and hurries', () => {
    const world = flooded();
    const a = standAt(world, 0, 0, 0);
    const mate = world.crew!.actors.find((m) => m.mind)!;
    mate.x = mate.prevX = 6;
    mate.z = mate.prevZ = 0;
    mate.y = mate.prevY = a.y;
    a.carry = true;
    const events = use(world);
    expect(whats(events)).toEqual(expect.arrayContaining(['throw', 'soaked']));
    expect(mate.soaked).toBeGreaterThan(0);
    expect(mate.mind!.pep).toBeGreaterThan(0);
    expect(mate.mind!.wait).toBe(0);
  });

  test('a pirate that falls into the sea loses it', () => {
    const world = flooded();
    const a = standAt(world, 0, 0);
    a.carry = true;
    a.ship = 0;
    a.mode = 'swim';
    run(world, 2, pirate());
    expect(a.carry).toBe(false);
  });
});

describe('the mates', () => {
  test('leave a fresh hole to the player for a moment; then the carpenter patches it, and the others bail', () => {
    const world = voyage(4);
    hit(world, world.config.crew.hull.holeEvery * 2);
    expect(openHoles(deck(world))).toBe(2);
    const early = run(world, Math.floor(60 * (world.config.crew.hull.mateAfter - 0.5)));
    expect(whats(early)).not.toContain('hammer');
    const events = [...early, ...run(world, 60 * 40)];
    expect(openHoles(deck(world))).toBe(0);
    expect(whats(events).filter((w) => w === 'patched')).toHaveLength(2);
    deck(world).water = 0.3;
    const level = deck(world).water;
    const later = run(world, 60 * 90);
    expect(whats(later)).toContain('throw');
    expect(deck(world).water).toBeLessThan(Math.max(level * 0.6, world.config.crew.hull.bailFrom + 0.01));
    expect(world.phase).toBe('running');
  });

  test('two mates do not hammer on the same hole', () => {
    const world = voyage(4);
    hit(world, world.config.crew.hull.holeEvery);
    let both = false;
    for (let i = 0; i < 60 * 20; i++) {
      stepWorld(world, EMPTY_INPUT);
      if (world.crew!.actors.filter((a) => a.task?.what === 'patch').length > 1) both = true;
    }
    expect(both).toBe(false);
    expect(openHoles(deck(world))).toBe(0);
  });

  test('the same voyage floods and is mended the same way twice', () => {
    const play = () => {
      const world = voyage(9);
      hit(world, 70);
      run(world, 60 * 30);
      return JSON.stringify([deck(world).water, deck(world).holes, world.crew!.actors.map((a) => [a.x, a.z, a.carry])]);
    };
    expect(play()).toBe(play());
  });
});

import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { actorOf, deckOf, floorAt, IDLE_INPUT, placeOf, seatOf, toRail, toSea, usable, type Actor, type PirateInput } from '../crew';
import { EMPTY_INPUT, type GameEvent, type InputState, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { addDummy, addEnemy, ofType, quietWorld, sea } from './helpers';

/** A voyage where nothing arrives by itself. */
function voyage(seed = 1): World {
  const world = createWorld(createVoyageConfig({ arena: sea() }), seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const seat = (world: World): Actor => seatOf(world.crew!)!;
const pirate = (held: Partial<PirateInput> = {}): InputState => ({ ...EMPTY_INPUT, pirate: { ...IDLE_INPUT, ...held } });

/** Steps with the same input and returns the events. */
function run(world: World, steps: number, input: InputState = EMPTY_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    stepWorld(world, input);
    events.push(...drainEvents(world));
  }
  return events;
}

/** One press of the context button. */
function use(world: World): GameEvent[] {
  return [...run(world, 1, pirate({ use: true })), ...run(world, 1, pirate())];
}

/** Sends every mate to sleep on the foredeck, so only the player's pirate acts and nobody is in its way. */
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

/** Puts the player's pirate on deck, on foot. */
function standAt(world: World, x: number, z: number): Actor {
  const a = seat(world);
  if (a.mode === 'post') use(world);
  a.x = a.prevX = x;
  a.z = a.prevZ = z;
  a.y = a.prevY = floorAt(deckOf('player')!, x, z);
  a.vx = a.vz = a.vy = 0;
  a.mode = 'walk';
  return a;
}

/** The direction on the sea chart that is (bow, starboard) on board. */
const onBoard = (world: World, bow: number, starboard: number) => {
  const h = world.player.heading;
  return { moveX: Math.cos(h) * bow - Math.sin(h) * starboard, moveY: Math.sin(h) * bow + Math.cos(h) * starboard };
};

describe('a quick battle', () => {
  test('has no crew, and the ship obeys the input as before', () => {
    const world = quietWorld();
    expect(world.crew).toBeNull();
    const y = world.player.y;
    for (let i = 0; i < 60; i++) stepWorld(world, { ...EMPTY_INPUT, forward: true });
    expect(world.player.y).toBeLessThan(y - 20);
  });
});

describe('the guns of the broadside', () => {
  test('stand on the deck: nobody walks through a breech, and a jump clears it', () => {
    const world = voyage();
    mute(world);
    const plan = deckOf('player')!;
    const breech = plan.pillars.find((p) => p.h !== undefined && p.z > 0 && p.x === 0)!;
    expect(breech).toBeDefined();
    const a = standAt(world, breech.x, 6);
    run(world, 120, pirate(onBoard(world, 0, 1)));
    expect(Math.hypot(a.x - breech.x, a.z - breech.z)).toBeGreaterThanOrEqual(breech.r + world.config.crew.radius - 0.05);
    expect(a.ship).toBe(world.player.id);
    // Beside it the same walk reaches the rail.
    const b = standAt(world, breech.x + 8, 6);
    run(world, 120, pirate(onBoard(world, 0, 1)));
    expect(b.z).toBeGreaterThan(breech.z - breech.r);
  });
});

describe('the crew of a voyage', () => {
  test('is a captain at the wheel and three different mates, the same for the same seed', () => {
    const [a, b, c] = [voyage(7), voyage(7), voyage(8)];
    const kinds = (w: World) => w.crew!.actors.map((p) => p.kind);
    expect(kinds(a)).toEqual(kinds(b));
    expect(kinds(a)[0]).toBe('captain');
    expect(new Set(kinds(a)).size).toBe(4);
    expect([kinds(a).join(), kinds(c).join(), kinds(voyage(9)).join(), kinds(voyage(10)).join()].some((k) => k !== kinds(a).join())).toBe(true);
    expect(seat(a).mode).toBe('post');
    expect(a.crew!.decks[0]!.helm).toBe(seat(a).id);
    expect(a.crew!.actors.every((p) => toRail(deckOf('player')!, p.x, p.z) < 0)).toBe(true);
  });

  test('the ship only obeys the pirate at her wheel', () => {
    const world = voyage();
    mute(world);
    const y = world.player.y;
    run(world, 60, { ...EMPTY_INPUT, forward: true });
    const sailed = y - world.player.y;
    expect(sailed).toBeGreaterThan(20);
    const left = use(world);
    expect(ofType(left, 'helm').at(-1)).toMatchObject({ actor: 0 });
    expect(seat(world).mode).toBe('walk');
    run(world, 180, { ...EMPTY_INPUT, forward: true, pirate: { ...IDLE_INPUT } });
    expect(world.player.speed).toBe(0);
    const before = world.player.y;
    run(world, 60, { ...EMPTY_INPUT, forward: true, fireFront: true, pirate: { ...IDLE_INPUT } });
    expect(world.player.y).toBe(before);
    expect(world.projectiles).toHaveLength(0);
  });

  test('the wheel changes hands: a mate takes it when it is free and needed, and gives it up to the player', () => {
    const world = voyage();
    addDummy(world, 'shooter', world.player.x + 420, world.player.y);
    const me = seat(world);
    use(world);
    const events = run(world, 60 * 14, pirate());
    const taken = ofType(events, 'helm').find((e) => e.actor !== 0);
    expect(taken).toBeDefined();
    const mate = actorOf(world.crew!, taken!.actor)!;
    expect(mate.id).not.toBe(me.id);
    expect(mate.mind?.role).toBe('mate');
    expect(taken!.mine).toBe(false);
    // The mate sails her: she gathers way without the player touching anything.
    expect(Math.hypot(world.player.x - 1200, world.player.y - 1200)).toBeGreaterThan(30);
    // Back to the wheel and ask for it.
    const wheel = deckOf('player')!.posts.find((p) => p.kind === 'wheel')!;
    standAt(world, wheel.standX + 3, wheel.standZ + 2);
    expect(usable(world, world.crew!, me)?.what).toBe('wheel');
    const back = use(world);
    expect(ofType(back, 'helm').at(-1)).toMatchObject({ actor: me.id, mine: true });
    expect(mate.mode).toBe('walk');
    expect(world.crew!.decks[0]!.helm).toBe(me.id);
  });

  test('switching pirates hands the player another body and gives the old one its own head back', () => {
    const world = voyage();
    const first = seat(world);
    run(world, 1, { ...EMPTY_INPUT, swap: true });
    const second = seat(world);
    expect(second.id).not.toBe(first.id);
    expect(second.mind).toBeNull();
    expect(first.mind).not.toBeNull();
    // The captain is still at the wheel, but it is a mate now: the player's keys no longer steer.
    expect(world.crew!.decks[0]!.helm).toBe(first.id);
    const y = world.player.y;
    run(world, 30, { ...EMPTY_INPUT, forward: true });
    expect(world.player.y).toBe(y);
    for (let i = 0; i < 3; i++) run(world, 1, { ...EMPTY_INPUT, swap: true });
    expect(seat(world).id).toBe(first.id);
  });
});

describe('walking the deck', () => {
  test('a pirate walks where it is told, in the frame of the ship, and stops at the rail', () => {
    const world = voyage();
    mute(world);
    const a = standAt(world, 0, 6);
    run(world, 30, pirate(onBoard(world, 1, 0)));
    expect(a.x).toBeGreaterThan(5);
    expect(Math.abs(a.z - 6)).toBeLessThan(0.5);
    run(world, 240, pirate(onBoard(world, 0, 1)));
    const plan = deckOf('player')!;
    expect(toRail(plan, a.x, a.z)).toBeLessThan(-2);
    expect(toRail(plan, a.x, a.z)).toBeGreaterThan(-3);
    expect(a.ship).toBe(world.player.id);
    expect(a.mode).toBe('walk');
  });

  test('running is faster than walking, and each of the cast has its own pace', () => {
    const world = voyage();
    mute(world);
    const a = standAt(world, -10, 8);
    run(world, 40, pirate(onBoard(world, 1, 0)));
    const walked = a.x + 10;
    standAt(world, -10, 8);
    run(world, 40, pirate({ ...onBoard(world, 1, 0), run: true }));
    expect(a.x + 10).toBeGreaterThan(walked * 1.4);
    const { kinds } = world.config.crew;
    expect(kinds.kid.pace).toBeGreaterThan(kinds.oldsalt.pace);
  });

  test('the deck carries the crew: the ship sails and turns, and everybody stays where they stood on her', () => {
    const world = voyage();
    mute(world);
    const mate = world.crew!.actors[1]!;
    const [x, z] = [mate.x, mate.z];
    const from = placeOf(world, mate);
    run(world, 120, { ...EMPTY_INPUT, forward: true, turnRight: true });
    expect(mate.x).toBeCloseTo(x, 5);
    expect(mate.z).toBeCloseTo(z, 5);
    const to = placeOf(world, mate);
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(60);
    const spot = toSea(world.player, x, z);
    expect(to.x).toBeCloseTo(spot.x, 5);
    expect(to.y).toBeCloseTo(spot.y, 5);
    expect(Math.abs(to.face - from.face)).toBeGreaterThan(0.5);
  });

  test('stairs lead to the quarterdeck; its front wall does not', () => {
    const world = voyage();
    mute(world);
    const a = standAt(world, -16, 0);
    run(world, 120, pirate(onBoard(world, -1, 0)));
    expect(a.y).toBe(16);
    expect(a.x).toBeGreaterThan(-29);
    standAt(world, -16, 12);
    run(world, 120, pirate(onBoard(world, -1, 0)));
    expect(a.y).toBe(27);
    expect(a.x).toBeLessThan(-31);
    // Walking off its front edge is a drop to the main deck.
    standAt(world, -34, 0);
    const events = run(world, 90, pirate(onBoard(world, 1, 0)));
    expect(a.y).toBe(16);
    expect(ofType(events, 'pirate').some((e) => e.what === 'land' || e.what === 'thud')).toBe(true);
  });

  test('a jump goes up and comes down on the same planks, even while the ship sails', () => {
    const world = voyage();
    mute(world);
    world.player.speed = 120;
    const a = standAt(world, 4, 5);
    const events = run(world, 1, pirate({ jump: true }));
    expect(ofType(events, 'pirate')[0]).toMatchObject({ what: 'jump', mine: true });
    let top = 0;
    for (let i = 0; i < 60; i++) {
      run(world, 1, pirate({ jump: true })); // held: it must not jump again by itself
      top = Math.max(top, a.y - 16);
    }
    expect(top).toBeGreaterThan(6);
    expect(top).toBeLessThan(9);
    expect(a.mode).toBe('walk');
    expect(a.x).toBeCloseTo(4, 5);
    expect(a.z).toBeCloseTo(5, 5);
  });

  test('a mast is walked around, not through', () => {
    const world = voyage();
    mute(world);
    const a = standAt(world, -20, 0.4);
    run(world, 200, pirate(onBoard(world, 1, 0)));
    expect(a.x).toBeGreaterThan(0);
    for (const p of deckOf('player')!.pillars) expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeGreaterThan(p.r + 2.3);
  });
});

describe('overboard', () => {
  /** Runs and jumps over the starboard rail. */
  function jumpOverboard(world: World): GameEvent[] {
    const a = standAt(world, 0, 12);
    const events = run(world, 6, pirate({ ...onBoard(world, 0, 1), run: true }));
    events.push(...run(world, 1, pirate({ ...onBoard(world, 0, 1), run: true, jump: true })));
    for (let i = 0; i < 120 && a.mode !== 'swim'; i++) events.push(...run(world, 1, pirate({ ...onBoard(world, 0, 1), run: true })));
    return events;
  }

  test('a jump at the rail ends in the sea, with a splash, and the pirate swims', () => {
    const world = voyage();
    mute(world);
    const a = seat(world);
    const events = jumpOverboard(world);
    expect(ofType(events, 'pirate').map((e) => e.what)).toEqual(expect.arrayContaining(['jump', 'overboard', 'splash']));
    expect(a.mode).toBe('swim');
    expect(a.ship).toBe(0);
    expect(a.y).toBe(0);
    expect(a.soaked).toBeGreaterThan(0);
    // In the water it is slow, and the hull is a wall.
    const before = { x: a.x, z: a.z };
    run(world, 60, pirate({ moveX: 1, moveY: 0 }));
    expect(Math.hypot(a.x - before.x, a.z - before.z)).toBeLessThan(world.config.crew.swim * 1.05);
    run(world, 600, pirate({ moveX: -1, moveY: 0 }));
    expect(a.ship).toBe(0);
    expect(a.x).toBeGreaterThan(world.player.x + 20);
  });

  test('walking alone never crosses the rail', () => {
    const world = voyage();
    mute(world);
    const a = standAt(world, 0, 12);
    for (const [bow, side] of [[0, 1], [1, 1], [1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1]] as const) run(world, 200, pirate({ ...onBoard(world, bow, side), run: true }));
    expect(a.ship).toBe(world.player.id);
  });

  test('a ladder brings a swimmer back on deck', () => {
    const world = voyage();
    mute(world);
    const a = seat(world);
    jumpOverboard(world);
    const ladder = deckOf('player')!.posts.find((p) => p.kind === 'ladder' && p.z > 0)!;
    for (let i = 0; i < 900 && usable(world, world.crew!, a)?.what !== 'ladder'; i++) {
      const at = toSea(world.player, ladder.x, ladder.z + 3);
      const d = Math.hypot(at.x - a.x, at.y - a.z) || 1;
      run(world, 1, pirate({ moveX: (at.x - a.x) / d, moveY: (at.y - a.z) / d }));
    }
    expect(usable(world, world.crew!, a)?.what).toBe('ladder');
    const events = use(world);
    expect(a.mode).toBe('climb');
    events.push(...run(world, Math.ceil(world.config.crew.climbSec * 60) + 2, pirate()));
    expect(ofType(events, 'pirate').map((e) => e.what)).toEqual(expect.arrayContaining(['climb', 'aboard']));
    expect(a.mode).toBe('walk');
    expect(a.ship).toBe(world.player.id);
    expect(toRail(deckOf('player')!, a.x, a.z)).toBeLessThan(0);
    expect(a.y).toBe(16);
  });

  test('a swimmer left far behind is fished out and comes back out of the barrel', () => {
    const world = voyage();
    mute(world);
    const a = seat(world);
    jumpOverboard(world);
    world.player.x += 600;
    world.player.prevX += 600;
    const events = run(world, 60 * 8, pirate());
    expect(ofType(events, 'pirate').map((e) => e.what)).toEqual(expect.arrayContaining(['fished', 'back']));
    expect(a.ship).toBe(world.player.id);
    expect(a.mode).toBe('walk');
    expect(toRail(deckOf('player')!, a.x, a.z)).toBeLessThan(0);
  });

  test('mates that fall in swim to a ladder and climb back by themselves', () => {
    const world = voyage();
    const mate = world.crew!.actors[2]!;
    const at = toSea(world.player, 0, 40);
    Object.assign(mate, { ship: 0, x: at.x, z: at.y, y: 0, prevX: at.x, prevZ: at.y, prevY: 0, mode: 'swim' });
    const events = run(world, 60 * 20, pirate());
    expect(mate.ship).toBe(world.player.id);
    expect(ofType(events, 'pirate').some((e) => e.what === 'aboard' && e.actor === mate.id)).toBe(true);
  });
});

describe('the guns on the rail', () => {
  test('are aimed by whoever mans them, inside their arc, and fire a ball that hurts', () => {
    const world = voyage();
    mute(world);
    const plan = deckOf('player')!;
    const index = plan.posts.findIndex((p) => p.kind === 'gun' && p.z > 0 && p.x > 0);
    const post = plan.posts[index]!;
    // The ship looks north; starboard is east.
    const target = addDummy(world, 'shooter', world.player.x + 260, world.player.y - 90);
    const a = standAt(world, post.standX + 2, post.standZ - 1);
    expect(usable(world, world.crew!, a)).toMatchObject({ what: 'gun', post: index });
    use(world);
    expect(a.mode).toBe('post');
    const gun = world.crew!.decks[0]!.guns.find((g) => g.post === index)!;
    expect(gun.actor).toBe(a.id);
    const muzzle = toSea(world.player, post.x, post.z);
    const aim = Math.atan2(target.y - muzzle.y, target.x - muzzle.x);
    run(world, 40, pirate({ aim }));
    expect(world.player.heading + post.face + gun.yaw).toBeCloseTo(aim, 1);
    const hp = target.hp;
    const events = run(world, 60, pirate({ aim, act: true }));
    const fired = ofType(events, 'fired');
    expect(fired).toHaveLength(1);
    expect(fired[0]).toMatchObject({ weapon: 'swivel', kind: 'player', gunner: a.id });
    expect(target.hp).toBe(hp - world.config.crew.swivel.damage);
    // It reloads: holding the cord does not fire again before the reload is over.
    expect(gun.cooldown).toBeGreaterThan(0);
    // Behind the ship is outside its arc.
    run(world, 120, pirate({ aim: aim + Math.PI }));
    expect(Math.abs(gun.yaw)).toBeCloseTo(post.arc!, 5);
    // The ship's own keys do nothing from here.
    const y = world.player.y;
    run(world, 30, { ...pirate({ aim }), forward: true });
    expect(world.player.y).toBe(y);
  });

  test('the gunner mans a gun that bears on an enemy and hits it without help', () => {
    const world = voyage(3);
    const target = addDummy(world, 'shooter', world.player.x + 240, world.player.y);
    const hp = target.hp;
    const events = run(world, 60 * 25, pirate());
    const shots = ofType(events, 'fired').filter((e) => e.weapon === 'swivel');
    expect(shots.length).toBeGreaterThan(2);
    const gunner = world.crew!.actors.find((a) => a.mind?.role === 'gunner')!;
    expect(shots.every((e) => e.gunner === gunner.id)).toBe(true);
    expect(target.hp).toBeLessThan(hp);
  });

  test('a player takes a gun from a mate, and the mate keeps away for a while', () => {
    const world = voyage(3);
    addDummy(world, 'shooter', world.player.x + 240, world.player.y);
    const gunner = world.crew!.actors.find((a) => a.mind?.role === 'gunner')!;
    for (let i = 0; i < 60 * 20 && gunner.mode !== 'post'; i++) run(world, 1, pirate());
    expect(gunner.mode).toBe('post');
    const index = gunner.post;
    const post = deckOf('player')!.posts[index]!;
    const a = standAt(world, post.standX - 3, post.standZ);
    expect(usable(world, world.crew!, a)).toMatchObject({ what: 'gun', post: index });
    use(world);
    expect(a.mode).toBe('post');
    expect(gunner.mode).toBe('walk');
    expect(gunner.mind!.shy).toBeGreaterThan(0);
    expect(world.crew!.decks[0]!.guns.find((g) => g.post === index)!.actor).toBe(a.id);
  });
});

describe('a voyage', () => {
  test('has no clock: it goes on until the captain retires', () => {
    const world = voyage();
    run(world, 60 * 60 * 4, EMPTY_INPUT);
    expect(world.phase).toBe('running');
    const events = run(world, 1, { ...EMPTY_INPUT, retire: true });
    expect(world.phase).toBe('ended');
    expect(world.endReason).toBe('retired');
    expect(ofType(events, 'ended')[0]).toMatchObject({ reason: 'retired' });
  });

  test('ends when the ship is lost, and the crew ends up in the water', () => {
    const world = voyage();
    world.player.hp = 1;
    addEnemy(world, 'chaser', world.player.x + 60, world.player.y);
    let ended = false;
    for (let i = 0; i < 600 && !ended; i++) ended = ofType(run(world, 1), 'ended').length > 0;
    expect(world.endReason).toBe('destroyed');
    expect(world.crew!.decks[0]!.helm).toBe(0);
  });

  test('is the same voyage for the same seed and the same inputs', () => {
    const play = (seed: number) => {
      const world = createWorld(createVoyageConfig({ arena: sea() }), seed);
      const log: string[] = [];
      for (let i = 0; i < 60 * 50; i++) {
        const t = Math.floor(i / 60);
        const input: InputState =
          t < 4 ? { ...EMPTY_INPUT, forward: true, turnRight: i % 90 < 30 }
          : i === 240 ? pirate({ use: true })
          : t < 12 ? pirate({ moveX: Math.cos(i / 40), moveY: Math.sin(i / 40), run: i % 120 < 60, jump: i % 75 === 0 })
          : i === 720 ? { ...EMPTY_INPUT, swap: true }
          : pirate({ moveX: Math.sin(i / 70), moveY: Math.cos(i / 50), use: i % 200 === 0, act: i % 9 === 0, aim: i / 100 });
        stepWorld(world, input);
        for (const e of drainEvents(world)) log.push(e.type + ('what' in e ? e.what : '') + ('x' in e ? Math.round(e.x * 100) : ''));
      }
      const poses = world.crew!.actors.map((a) => [a.ship, a.mode, a.x, a.z, a.y, a.face].join());
      return JSON.stringify([log, poses, world.player.x, world.player.y, world.score, world.enemies.map((e) => [e.x, e.y, e.hp])]);
    };
    expect(play(11)).toBe(play(11));
    expect(play(11)).not.toBe(play(12));
  });
});

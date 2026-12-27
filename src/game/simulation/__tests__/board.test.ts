import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { cleared, deckOf, floorAt, IDLE_INPUT, linkOf, placeOf, ropeEnds, seatOf, toDeck, toRail, usable, type Actor, type PirateInput } from '../crew';
import { EMPTY_INPUT, type GameEvent, type InputState, type Ship, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { addDummy, addEnemy, ofType, sea } from './helpers';

/** A voyage on open water where nothing arrives by itself. */
function voyage(seed = 1): World {
  const world = createWorld(createVoyageConfig({ arena: sea() }), seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const seat = (world: World): Actor => seatOf(world.crew!)!;
const pirate = (held: Partial<PirateInput> = {}, ship: Partial<InputState> = {}): InputState => ({ ...EMPTY_INPUT, ...ship, pirate: { ...IDLE_INPUT, ...held } });
const what = (events: GameEvent[], actor?: number) => ofType(events, 'pirate').filter((e) => actor === undefined || e.actor === actor).map((e) => e.what);

function run(world: World, steps: number, input: InputState = pirate()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    stepWorld(world, input);
    events.push(...drainEvents(world));
  }
  return events;
}

const use = (world: World): GameEvent[] => [...run(world, 1, pirate({ use: true })), ...run(world, 1, pirate())];

/** A sloop that does nothing, off our starboard side. */
function prize(world: World, off = 100): Ship {
  const p = world.player;
  const ship = addDummy(world, 'shooter', p.x - Math.sin(p.heading) * off, p.y + Math.cos(p.heading) * off);
  ship.heading = ship.prevHeading = p.heading + 0.4;
  return ship;
}

/** Grapnels over from the wheel, and the wait until she lies alongside. */
function lashed(world: World): { ship: Ship; events: GameEvent[] } {
  const ship = prize(world);
  const events = [...run(world, 1, pirate({}, { grapple: true })), ...run(world, 60 * 8)];
  return { ship, events };
}

function standAt(world: World, x: number, z: number, on: Ship = world.player): Actor {
  const a = seat(world);
  if (a.mode === 'post') use(world);
  a.ship = on.id;
  a.x = a.prevX = x;
  a.z = a.prevZ = z;
  a.y = a.prevY = floorAt(deckOf(on.kind)!, x, z);
  a.vx = a.vz = a.vy = 0;
  a.mode = 'walk';
  return a;
}

/** Sends our mates to sleep and hers away: only the player's pirate acts. */
function alone(world: World, hers = true) {
  for (const a of world.crew!.actors) {
    if (a.team === 0 && a.mind) a.mind.wait = a.mind.shy = 1e9;
    if (a.team !== 0 && hers) a.mode = 'away';
  }
}

const ropeEnd = (world: World, index = 0) => {
  const link = world.crew!.links[0]!;
  const ends = ropeEnds(world, world.crew!, link, index)!;
  return { link, ends, mine: toDeck(world.player, ends.ours.x, ends.ours.y), hers: toDeck(world.enemies.find((e) => e.id === link.ship)!, ends.theirs.x, ends.theirs.y) };
};

describe('grapnels', () => {
  test('only whoever holds the wheel throws them, only at a ship alongside, and they haul her in until the hulls lie side by side', () => {
    const world = voyage();
    const far = addDummy(world, 'shooter', world.player.x + 600, world.player.y);
    run(world, 1, pirate({}, { grapple: true }));
    expect(world.crew!.links).toEqual([]);
    far.alive = false;

    const { ship, events } = lashed(world);
    expect(what(events)).toContain('grapple');
    expect(what(events)).toContain('taut');
    const link = linkOf(world.crew!, ship.id)!;
    expect(link).toMatchObject({ by: 'us', side: 1, taut: true });
    expect(ship.held).toBe(true);
    // Parallel, a beam and a little water apart.
    const l = toDeck(world.player, ship.x, ship.y);
    expect(Math.abs(l.x)).toBeLessThan(3);
    expect(l.z).toBeGreaterThan(50);
    expect(l.z).toBeLessThan(62);
    expect(Math.abs(Math.sin(ship.heading - world.player.heading))).toBeLessThan(0.1);
    // Her own crew is on her deck now.
    expect(world.crew!.actors.filter((a) => a.team === ship.id).length).toBe(world.config.crew.board.boarders);
    // Nobody sails off with a ship in tow.
    const at = { x: world.player.x, y: world.player.y };
    run(world, 120, pirate({}, { forward: true }));
    expect(Math.hypot(world.player.x - at.x, world.player.y - at.y)).toBeLessThan(3);
  });

  test('a pirate away from the wheel throws nothing, and the same order lets her go again', () => {
    const world = voyage();
    prize(world);
    use(world);
    world.crew!.decks[0]!.helm = 0;
    for (const a of world.crew!.actors) if (a.mind) a.mind.wait = a.mind.shy = 1e9;
    run(world, 2, pirate({}, { grapple: true }));
    expect(world.crew!.links).toEqual([]);

    const w2 = voyage();
    const { ship } = lashed(w2);
    const events = [...run(w2, 1, pirate({}, { grapple: true })), ...run(w2, 5)];
    expect(w2.crew!.links).toEqual([]);
    expect(ship.held).toBe(false);
    expect(what(events)).toContain('adrift');
  });

  test('a quick battle knows none of it', () => {
    const world = createWorld(createVoyageConfig({ arena: sea() }), 1);
    expect(world.crew!.links).toEqual([]);
  });
});

describe('crossing', () => {
  test('hand over hand along a line: from our rail to her deck, and back', () => {
    const world = voyage();
    const { ship } = lashed(world);
    alone(world);
    const { mine } = ropeEnd(world);
    const me = standAt(world, mine.x, mine.z - 3);
    expect(usable(world, world.crew!, me)?.what).toBe('rope');
    const events = [...use(world), ...run(world, 20)];
    expect(what(events, me.id)).toContain('rope');
    expect(me.mode).toBe('cross');
    // Over the water between the hulls, hanging below the line.
    const mid = placeOf(world, me);
    expect(toRail(deckOf('player')!, toDeck(world.player, mid.x, mid.y).x, toDeck(world.player, mid.x, mid.y).z)).toBeGreaterThan(0);
    const landed = run(world, 60 * 6);
    expect(what(landed, me.id)).toContain('boarded');
    expect(me.ship).toBe(ship.id);
    expect(me.mode).toBe('walk');
    // And home the same way.
    const { hers } = ropeEnd(world);
    standAt(world, hers.x, hers.z + 3, ship);
    expect(usable(world, world.crew!, me)?.what).toBe('rope');
    use(world);
    run(world, 60 * 6);
    expect(me.ship).toBe(world.player.id);
  });

  test('a swing from her masthead: let go over her deck and land on it', () => {
    const world = voyage();
    const { ship } = lashed(world);
    alone(world);
    const me = standAt(world, -8, 5);
    expect(usable(world, world.crew!, me)?.what).toBe('swing');
    const events = use(world);
    expect(what(events, me.id)).toContain('swing');
    const plan = deckOf(ship.kind)!;
    let out: GameEvent[] = [];
    for (let i = 0; i < 300; i++) {
      const l = toDeck(ship, me.x, me.z);
      if (toRail(plan, l.x, l.z) < -4) break;
      out = [...out, ...run(world, 1)];
    }
    expect(me.mode).toBe('cross');
    out = [...out, ...run(world, 1, pirate({ jump: true })), ...run(world, 90)];
    expect(what(out, me.id)).toContain('release');
    expect(what(out, me.id)).not.toContain('flop');
    expect(me.ship).toBe(ship.id);
    expect(me.mode).toBe('walk');
  });

  test('let go too early and it is the sea; never let go and it swings home', () => {
    const world = voyage();
    lashed(world);
    alone(world);
    const me = standAt(world, -8, 5);
    use(world);
    // Clear of our own rail, not yet over hers.
    const [ours, hers] = [deckOf('player')!, world.enemies.find((e) => e.id === world.crew!.links[0]!.ship)!];
    for (let i = 0; i < 200; i++) {
      const [l, h] = [toDeck(world.player, me.x, me.z), toDeck(hers, me.x, me.z)];
      if (toRail(ours, l.x, l.z) > 5 && toRail(deckOf(hers.kind)!, h.x, h.z) > 5) break;
      run(world, 1);
    }
    expect(me.mode).toBe('cross');
    const early = [...run(world, 1, pirate({ jump: true })), ...run(world, 120)];
    expect(what(early, me.id)).toContain('flop');
    expect(what(early, me.id)).toContain('splash');
    expect(me.mode).toBe('swim');

    const w2 = voyage();
    lashed(w2);
    alone(w2);
    const two = standAt(w2, -8, 5);
    use(w2);
    run(w2, Math.ceil(w2.config.crew.board.swingSec * 2 * 60) + 90);
    expect(two.ship).toBe(w2.player.id);
    expect(two.mode).toBe('walk');
  });
});

describe('her deck', () => {
  test('her crew fights whoever comes aboard; cleared, her hold is plundered once and then her seacocks sink her as ours', () => {
    const world = voyage();
    const { ship } = lashed(world);
    alone(world, false);
    const me = standAt(world, 8, 0, ship);
    // With her crew still standing, nothing is offered.
    expect(cleared(world.crew!, ship.id)).toBe(false);
    expect(usable(world, world.crew!, me)).toBeNull();
    const fight = run(world, 60 * 4);
    expect(what(fight).filter((w) => w === 'slash').length).toBeGreaterThan(0);
    expect(me.hp).toBeLessThan(100);

    for (const a of world.crew!.actors) if (a.team === ship.id) a.mode = 'away';
    standAt(world, 8, 0, ship);
    me.hp = 100;
    expect(usable(world, world.crew!, me)?.what).toBe('plunder');
    const score = world.score;
    const events = use(world);
    expect(what(events, me.id)).toContain('plunder');
    expect(world.score).toBe(score + world.config.crew.board.plunderScore);
    // A treasure: a card is owed.
    expect(world.phase).toBe('choosing');
    stepWorld(world, { ...EMPTY_INPUT, choose: 0 });
    for (let i = 0; i < 900 && world.phase === 'choosing'; i++) stepWorld(world, { ...EMPTY_INPUT, choose: 0 });
    expect(world.phase).toBe('running');
    // (The hand comes off the button while the cards are on the table.)
    run(world, 2);
    // The same hatch, a second time: her seacocks.
    standAt(world, 8, 0, ship);
    expect(usable(world, world.crew!, me)?.what).toBe('scuttle');
    const kills = world.kills.shooter;
    const sunk = [...use(world), ...run(world, 30)];
    expect(what(sunk, me.id)).toContain('scuttle');
    expect(ship.alive).toBe(false);
    expect(world.kills.shooter).toBe(kills + 1);
    expect(world.crew!.links).toEqual([]);
    // The deck is gone from under him: he swims.
    run(world, 120);
    expect(['swim', 'air', 'climb', 'walk']).toContain(me.mode);
    expect(me.ship === 0 || me.ship === world.player.id).toBe(true);
  });
});

describe('boarders', () => {
  test('a chaser that reaches us on a voyage throws its lines instead of blowing itself up, and one of its crew comes over', () => {
    const world = voyage();
    world.tick = world.config.crew.board.calmSec * 60 + 1;
    const p = world.player;
    const chaser = addEnemy(world, 'chaser', p.x - Math.sin(p.heading) * 70, p.y + Math.cos(p.heading) * 70);
    let events: GameEvent[] = [];
    for (let i = 0; i < 60 * 20 && world.crew!.links.length === 0 && chaser.alive; i++) events = [...events, ...run(world, 1)];
    expect(chaser.alive).toBe(true);
    expect(what(events)).toContain('boarders');
    expect(ofType(events, 'chaserRammed')).toEqual([]);
    const link = world.crew!.links[0]!;
    expect(link.by).toBe('them');
    const hers = world.crew!.actors.filter((a) => a.team === chaser.id);
    events = run(world, 60 * 25);
    expect(what(events).includes('rope')).toBe(true);
    expect(hers.some((a) => a.ship === p.id || what(events, a.id).includes('boarded'))).toBe(true);
    // Mates do not stand and watch.
    const mates = world.crew!.actors.filter((a) => a.team === 0 && a.mind);
    expect(mates.some((m) => what(events, m.id).includes('slash'))).toBe(true);
  });

  test('their lines are cut at our rail: with the last one she drifts off', () => {
    const world = voyage();
    world.tick = world.config.crew.board.calmSec * 60 + 1;
    const p = world.player;
    const chaser = addEnemy(world, 'chaser', p.x - Math.sin(p.heading) * 70, p.y + Math.cos(p.heading) * 70);
    for (let i = 0; i < 60 * 20 && !world.crew!.links[0]?.taut; i++) run(world, 1);
    alone(world);
    let events: GameEvent[] = [];
    for (const index of [0, 1]) {
      const { mine } = ropeEnd(world, index);
      const me = standAt(world, mine.x, mine.z - Math.sign(mine.z) * 3);
      expect(usable(world, world.crew!, me)?.what).toBe('cut');
      events = [...events, ...use(world)];
      expect(what(events, me.id)).toContain('cutrope');
    }
    events = [...events, ...run(world, 5)];
    expect(what(events)).toContain('adrift');
    expect(world.crew!.links).toEqual([]);
    expect(chaser.held).toBe(false);
    // And not again at once.
    run(world, 60 * 10);
    expect(world.crew!.links).toEqual([]);
  });

  test('before the voyage has found its feet, a chaser still blows itself up as it always did', () => {
    const world = voyage();
    const p = world.player;
    addEnemy(world, 'chaser', p.x - Math.sin(p.heading) * 70, p.y + Math.cos(p.heading) * 70);
    let events: GameEvent[] = [];
    for (let i = 0; i < 60 * 15 && ofType(events, 'chaserRammed').length === 0; i++) events = [...events, ...run(world, 1)];
    expect(ofType(events, 'chaserRammed').length).toBe(1);
    expect(world.crew!.links).toEqual([]);
  });
});

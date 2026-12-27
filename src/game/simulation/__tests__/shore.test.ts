import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { deckOf, floorAt, IDLE_INPUT, placeOf, plankOf, seatOf, toSea, usable, type Actor, type PirateInput } from '../crew';
import { groundHeight } from '../terrain';
import { EMPTY_INPUT, type GameEvent, type InputState, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { addEnemy, ofType } from './helpers';

/** A voyage among the islands of the map, where nothing arrives by itself. */
function voyage(seed = 1): World {
  const config = createVoyageConfig({});
  // The rules of going ashore, without the skeletons that guard the chests (fight.test.ts has those).
  const world = createWorld({ ...config, crew: { ...config.crew, shore: { ...config.crew.shore, enabled: true }, fight: { ...config.crew.fight, guards: { ...config.crew.fight.guards, perChest: 0 } } } }, seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const seat = (world: World): Actor => seatOf(world.crew!)!;
const pirate = (held: Partial<PirateInput> = {}): InputState => ({ ...EMPTY_INPUT, pirate: { ...IDLE_INPUT, ...held } });
const what = (events: GameEvent[]) => ofType(events, 'pirate').map((e) => e.what);

function run(world: World, steps: number, input: InputState = EMPTY_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    stepWorld(world, input);
    events.push(...drainEvents(world));
  }
  return events;
}

const use = (world: World): GameEvent[] => [...run(world, 1, pirate({ use: true })), ...run(world, 1, pirate())];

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

/** Lays the ship off the first beach of an island, starboard side to the sand. */
function layOff(world: World, island: number, off = 46) {
  const { beach } = world.crew!.loot.find((c) => c.island === island)!;
  const p = world.player;
  p.x = p.prevX = beach.x - Math.cos(beach.inland) * off;
  p.y = p.prevY = beach.y - Math.sin(beach.inland) * off;
  p.heading = p.prevHeading = beach.inland - Math.PI / 2;
  p.speed = 0;
  return beach;
}

const post = (kind: string, starboard = true) => {
  const plan = deckOf('player')!;
  const index = plan.posts.findIndex((p) => p.kind === kind && (p.z === 0 || p.z > 0 === starboard));
  return { index, ...plan.posts[index]! };
};

function dropAnchor(world: World) {
  const capstan = post('capstan');
  standAt(world, capstan.standX, capstan.standZ);
  expect(usable(world, world.crew!, seat(world))?.what).toBe('capstan');
  return use(world);
}

/** Walks the player's pirate towards a spot of the sea chart until it is near, or the steps run out. */
function walkTo(world: World, x: number, y: number, near = 2.5, steps = 1500, run_ = false): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    const at = placeOf(world, seat(world));
    const d = Math.hypot(x - at.x, y - at.y);
    if (d < near) break;
    events.push(...run(world, 1, pirate({ moveX: (x - at.x) / d, moveY: (y - at.y) / d, run: run_ })));
  }
  return events;
}

/** Anchors off an island and goes down the plank. */
function goAshore(world: World, island: number) {
  mute(world);
  layOff(world, island);
  dropAnchor(world);
  const plank = post('plank');
  standAt(world, plank.standX, plank.standZ);
  return [...use(world), ...run(world, 60 * 8, pirate())];
}

describe('going ashore', () => {
  test('is on in every voyage: chests are buried on the islands', () => {
    const world = createWorld(createVoyageConfig({}), 1);
    expect(world.config.crew.shore.enabled).toBe(true);
    expect(world.crew!.loot.length).toBeGreaterThan(0);
  });

  test('can be switched off: no chest is buried, and the capstan, the planks and the canoe answer nobody', () => {
    const base = createVoyageConfig({});
    const world = createWorld({ ...base, crew: { ...base.crew, shore: { ...base.crew.shore, enabled: false } } }, 1);
    world.nextSpawnTick = Infinity;
    expect(world.crew!.loot).toEqual([]);
    mute(world);
    for (const kind of ['capstan', 'plank', 'ladder']) {
      const at = post(kind);
      standAt(world, at.standX, at.standZ);
      world.crew!.decks[0]!.anchored = kind === 'plank';
      expect(usable(world, world.crew!, seat(world))).toBeNull();
    }
  });
});

describe('the anchor', () => {
  test('the capstan drops it, and she lies where she is until it is weighed', () => {
    const world = voyage();
    mute(world);
    const events = dropAnchor(world);
    expect(what(events)).toContain('anchor');
    expect(world.crew!.decks[0]!.anchored).toBe(true);
    const wheel = post('wheel');
    standAt(world, wheel.standX, wheel.standZ);
    use(world);
    expect(seat(world).mode).toBe('post');
    const { x, y } = world.player;
    run(world, 180, { ...pirate(), forward: true, turnLeft: true });
    expect(Math.hypot(world.player.x - x, world.player.y - y)).toBeLessThan(1);
    const capstan = post('capstan');
    standAt(world, capstan.standX, capstan.standZ);
    expect(usable(world, world.crew!, seat(world))?.what).toBe('weigh');
    expect(what(use(world))).toContain('weigh');
    standAt(world, wheel.standX, wheel.standZ);
    use(world);
    run(world, 180, { ...pirate(), forward: true });
    expect(Math.hypot(world.player.x - x, world.player.y - y)).toBeGreaterThan(60);
  });

  test('a ship under way is brought up short', () => {
    const world = voyage();
    mute(world);
    run(world, 120, { ...pirate(), forward: true });
    expect(world.player.speed).toBeGreaterThan(80);
    world.crew!.decks[0]!.anchored = true;
    run(world, 120, { ...pirate(), forward: true });
    expect(world.player.speed).toBeLessThan(0.01);
  });

  test('a mate at the wheel does not sail an anchored ship away', () => {
    const world = voyage();
    world.crew!.decks[0]!.anchored = true;
    standAt(world, 0, 6);
    addEnemy(world, 'shooter', world.player.x + 300, world.player.y);
    const { x, y } = world.player;
    run(world, 60 * 12, pirate());
    expect(Math.hypot(world.player.x - x, world.player.y - y)).toBeLessThan(1);
  });
});

describe('the plank', () => {
  test('is only out while she lies at anchor', () => {
    const world = voyage();
    mute(world);
    layOff(world, 1);
    const plank = post('plank');
    standAt(world, plank.standX, plank.standZ);
    expect(usable(world, world.crew!, seat(world))).toBeNull();
    world.crew!.decks[0]!.anchored = true;
    expect(usable(world, world.crew!, seat(world))?.what).toBe('plank');
  });

  test('leads from the rail to the sand, and a pirate walks down it and back up', () => {
    const world = voyage();
    const events = goAshore(world, 1);
    const a = seat(world);
    expect(what(events)).toEqual(expect.arrayContaining(['plank', 'ashore']));
    expect(a.ship).toBe(0);
    expect(a.mode).toBe('walk');
    expect(groundHeight(world, a.x, a.z)).toBeGreaterThan(-world.config.crew.wade);
    // On the island it walks on the ground, uphill included.
    const { beach } = world.crew!.loot.find((c) => c.island === 1)!;
    walkTo(world, beach.x + Math.cos(beach.inland) * 40, beach.y + Math.sin(beach.inland) * 40, 3);
    expect(a.mode).toBe('walk');
    expect(a.y).toBeCloseTo(groundHeight(world, a.x, a.z), 3);
    expect(a.y).toBeGreaterThan(0.5);
    // And back: the foot of the plank takes it aboard.
    const deck = world.crew!.decks[0]!;
    const foot = plankOf(world, deck, world.player, post('plank').index)!.foot;
    walkTo(world, foot.x, foot.y, 3);
    expect(usable(world, world.crew!, a)?.what).toBe('plank');
    use(world);
    const back = run(world, 60 * 8, pirate());
    expect(what(back)).toContain('aboard');
    expect(a.ship).toBe(world.player.id);
    expect(a.mode).toBe('walk');
  });

  test('over open water it is a board to dive from', () => {
    const world = voyage();
    mute(world);
    world.player.x = world.player.prevX = 640;
    world.player.y = world.player.prevY = 330;
    dropAnchor(world);
    const plank = post('plank');
    standAt(world, plank.standX, plank.standZ);
    expect(usable(world, world.crew!, seat(world))?.what).toBe('dive');
    const events = [...use(world), ...run(world, 60 * 5, pirate())];
    expect(what(events)).toEqual(expect.arrayContaining(['plank', 'dive', 'splash']));
    expect(seat(world).mode).toBe('swim');
  });
});

describe('the canoe', () => {
  function launch(world: World) {
    mute(world);
    const beach = layOff(world, 1, 150);
    const ladder = post('ladder');
    standAt(world, ladder.standX, ladder.standZ);
    expect(usable(world, world.crew!, seat(world))?.what).toBe('launch');
    return { beach, events: use(world) };
  }

  test('is lowered by the ladder, with the pirate at its oars', () => {
    const world = voyage();
    const { events } = launch(world);
    const { boat } = world.crew!;
    expect(what(events)).toEqual(expect.arrayContaining(['launch', 'embark']));
    expect(boat.afloat).toBe(true);
    expect(boat.rower).toBe(seat(world).id);
    expect(seat(world).mode).toBe('row');
    expect(Math.hypot(boat.x - world.player.x, boat.y - world.player.y)).toBeLessThan(40);
  });

  test('moves by strokes, faster than a swimmer, and runs up the beach', () => {
    const world = voyage();
    const { beach } = launch(world);
    const { boat } = world.crew!;
    const from = { x: boat.x, y: boat.y };
    const events: GameEvent[] = [];
    let fastest = 0;
    for (let i = 0; i < 60 * 30 && !boat.beached; i++) {
      const d = Math.hypot(beach.x - boat.x, beach.y - boat.y) || 1;
      events.push(...run(world, 1, pirate({ moveX: (beach.x - boat.x) / d, moveY: (beach.y - boat.y) / d })));
      fastest = Math.max(fastest, boat.speed);
    }
    expect(what(events).filter((w) => w === 'stroke').length).toBeGreaterThanOrEqual(3);
    expect(fastest).toBeGreaterThan(world.config.crew.swim * 1.5);
    expect(boat.beached).toBe(true);
    expect(what(events)).toContain('beached');
    expect(Math.hypot(boat.x - from.x, boat.y - from.y)).toBeGreaterThan(60);
    // Out over the bow, onto the sand.
    expect(usable(world, world.crew!, seat(world))?.what).toBe('ashore');
    const out = [...use(world), ...run(world, 60, pirate())];
    expect(what(out)).toContain('ashore');
    expect(seat(world).mode).toBe('walk');
    expect(boat.rower).toBe(0);
    expect(groundHeight(world, seat(world).x, seat(world).z)).toBeGreaterThan(-world.config.crew.wade);
    // It waits where it was left, and takes the pirate home.
    run(world, 120, pirate());
    expect(boat.afloat).toBe(true);
    walkTo(world, boat.x, boat.y, 6);
    expect(usable(world, world.crew!, seat(world))?.what).toBe('embark');
    use(world);
    expect(seat(world).mode).toBe('row');
    const ladder = post('ladder');
    for (let i = 0; i < 60 * 40 && usable(world, world.crew!, seat(world))?.what !== 'ladder'; i++) {
      const at = toSea(world.player, ladder.x, ladder.z + 6);
      const d = Math.hypot(at.x - boat.x, at.y - boat.y) || 1;
      run(world, 1, pirate({ moveX: (at.x - boat.x) / d, moveY: (at.y - boat.y) / d }));
    }
    expect(usable(world, world.crew!, seat(world))?.what).toBe('ladder');
    use(world);
    const home = run(world, 60 * 3, pirate());
    expect(what(home)).toContain('aboard');
    expect(boat.afloat).toBe(false);
    expect(seat(world).ship).toBe(world.player.id);
  });

  test('away from any beach, getting out means a swim', () => {
    const world = voyage();
    launch(world);
    const out = world.player.heading + Math.PI / 2;
    run(world, 90, pirate({ moveX: Math.cos(out), moveY: Math.sin(out) }));
    expect(usable(world, world.crew!, seat(world))?.what).toBe('ashore');
    expect(what(use(world))).toContain('splash');
    expect(seat(world).mode).toBe('swim');
    expect(world.crew!.boat.rower).toBe(0);
  });
});

describe('treasure', () => {
  test('one chest lies under the sand of every island, the same for the same seed', () => {
    const [a, b] = [voyage(3), voyage(3)];
    expect(a.crew!.loot.length).toBe(a.land.length);
    expect(a.crew!.loot.map((c) => [c.x, c.y])).toEqual(b.crew!.loot.map((c) => [c.x, c.y]));
    for (const chest of a.crew!.loot) {
      expect(chest.state).toBe('buried');
      expect(groundHeight(a, chest.x, chest.y)).toBeGreaterThan(0.5);
    }
  });

  test('is dug out, carried down to the ship on the back, and pays when it is in the hold', () => {
    const world = voyage();
    goAshore(world, 1);
    const a = seat(world);
    const chest = world.crew!.loot.find((c) => c.island === 1)!;
    walkTo(world, chest.x, chest.y, 4, 4000);
    expect(usable(world, world.crew!, a)?.what).toBe('dig');
    use(world);
    const dug = run(world, 60 * 3, pirate());
    expect(what(dug)).toEqual(expect.arrayContaining(['dig', 'found']));
    expect(chest.state).toBe('ground');
    expect(usable(world, world.crew!, a)?.what).toBe('lift');
    use(world);
    expect(what(run(world, 60, pirate()))).toContain('lift');
    expect(a.haul).toBe(chest.id);
    // Under a chest nobody runs.
    run(world, 60, pirate({ moveX: 1, run: true }));
    expect(Math.hypot(a.vx, a.vz)).toBeLessThan(world.config.crew.walk * 0.8);
    const deck = world.crew!.decks[0]!;
    const foot = plankOf(world, deck, world.player, post('plank').index)!.foot;
    walkTo(world, foot.x, foot.y, 3, 6000);
    expect(usable(world, world.crew!, a)?.what).toBe('plank');
    use(world);
    run(world, 60 * 8, pirate());
    expect(a.ship).toBe(world.player.id);
    expect(a.haul).toBe(chest.id);
    const [hx, hz] = world.config.crew.hull.hatch;
    const here = toSea(world.player, hx + 3, hz + 3);
    walkTo(world, here.x, here.y, 2, 3000);
    expect(usable(world, world.crew!, a)?.what).toBe('stow');
    const score = world.score;
    for (const mate of world.crew!.actors) if (mate.mind) mate.mind.wait = 0;
    const events = [...use(world), ...run(world, 150, pirate())];
    expect(what(events)).toContain('stowed');
    expect(chest.state).toBe('stowed');
    expect(a.haul).toBe(0);
    expect(world.crew!.stowed).toBe(1);
    expect(world.score).toBeGreaterThanOrEqual(score + world.config.crew.shore.chestScore);
    // A chest is a card, as at sea.
    expect(ofType(events, 'choiceOpened')[0]?.reason).toBe('chest');
  });

  test('a chest set down stays on the island', () => {
    const world = voyage();
    goAshore(world, 1);
    const a = seat(world);
    const chest = world.crew!.loot.find((c) => c.island === 1)!;
    chest.state = 'ground';
    walkTo(world, chest.x, chest.y, 4, 4000);
    use(world);
    run(world, 60, pirate());
    expect(a.haul).toBe(chest.id);
    expect(usable(world, world.crew!, a)?.what).toBe('drop');
    expect(what(use(world))).toContain('drop');
    expect(chest.state).toBe('ground');
    expect(Math.hypot(chest.x - a.x, chest.y - a.z)).toBeLessThan(8);
  });
});

describe('the sea near an island', () => {
  test('a swimmer within reach of a beach is left to swim ashore', () => {
    const world = voyage();
    mute(world);
    const beach = layOff(world, 1, 60);
    const a = standAt(world, 0, 6);
    // Far from the ship, close to the sand.
    world.player.x = world.player.prevX = 640;
    world.player.y = world.player.prevY = 60;
    a.ship = 0;
    a.mode = 'swim';
    a.x = a.prevX = beach.x - Math.cos(beach.inland) * 40;
    a.z = a.prevZ = beach.y - Math.sin(beach.inland) * 40;
    a.y = 0;
    const events = run(world, 60 * 6, pirate());
    expect(what(events)).not.toContain('fished');
    const ashore = run(world, 60 * 10, pirate({ moveX: Math.cos(beach.inland), moveY: Math.sin(beach.inland) }));
    expect(what(ashore)).not.toContain('fished');
    expect(a.mode as string).toBe('walk');
    expect(a.ship).toBe(0);
  });
});

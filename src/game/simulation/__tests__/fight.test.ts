import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { deckOf, floorAt, IDLE_INPUT, maxHpOf, placeOf, seatOf, type Actor, type PirateInput } from '../crew';
import { groundHeight } from '../terrain';
import { EMPTY_INPUT, type GameEvent, type InputState, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { ofType, quietWorld } from './helpers';

function voyage(seed = 1): World {
  const world = createWorld(createVoyageConfig({}), seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const seat = (world: World): Actor => seatOf(world.crew!)!;
const pirate = (held: Partial<PirateInput> = {}): InputState => ({ ...EMPTY_INPUT, pirate: { ...IDLE_INPUT, ...held } });
const what = (events: GameEvent[], actor?: number) => ofType(events, 'pirate').filter((e) => actor === undefined || e.actor === actor).map((e) => e.what);
const guardsOf = (world: World) => world.crew!.actors.filter((a) => a.team !== 0);

function run(world: World, steps: number, input: InputState = EMPTY_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    stepWorld(world, input);
    events.push(...drainEvents(world));
  }
  return events;
}

/** One press of a button, then `after` steps with the hands off. */
const tap = (world: World, held: Partial<PirateInput>, after = 0, rest: Partial<PirateInput> = {}) => [...run(world, 1, pirate({ ...rest, ...held })), ...run(world, after, pirate(rest))];

/**
 * The player's captain on the island, `far` in front of one of its guards and looking at it. The other
 * guards are sent away; with `dummy` this one has no mind of its own and only takes what it is given.
 */
function faceOff(world: World, far = 6, dummy = true): { me: Actor; foe: Actor; way: number } {
  const [foe, ...others] = guardsOf(world);
  for (const o of others) o.mode = 'away';
  for (const mate of world.crew!.actors) if (mate.team === 0 && mate.mind) mate.mind.wait = mate.mind.shy = 1e9;
  const me = seat(world);
  const home = foe!.mind!.home!;
  // Towards the middle of the island there is ground to stand on.
  const land = world.land.find((l) => Math.hypot(l.lie.cx - home.x, l.lie.cy - home.y) < l.lie.reach + 40)!;
  let way = Math.atan2(land.lie.cy - home.y, land.lie.cx - home.x);
  for (let i = 0; i < 12 && groundHeight(world, home.x + Math.cos(way) * far, home.y + Math.sin(way) * far) < 1.5; i++) way += 0.5;
  world.crew!.decks[0]!.helm = 0;
  me.mode = 'walk';
  me.post = -1;
  me.ship = 0;
  me.x = me.prevX = home.x + Math.cos(way) * far;
  me.z = me.prevZ = home.y + Math.sin(way) * far;
  me.y = me.prevY = groundHeight(world, me.x, me.z);
  me.face = me.prevFace = way + Math.PI;
  me.vx = me.vz = me.vy = 0;
  foe!.face = foe!.prevFace = way;
  if (dummy) foe!.mind = null;
  // The ship waits out of the way.
  world.player.speed = 0;
  return { me, foe: foe!, way };
}

describe('guards', () => {
  test('two skeletons stand by every buried chest; a quick battle and a voyage without shore leave have none', () => {
    const world = voyage();
    const { loot } = world.crew!;
    expect(loot.length).toBeGreaterThan(0);
    expect(guardsOf(world).length).toBe(loot.length * 2);
    for (const g of guardsOf(world)) {
      expect(g.kind).toBe('skeleton');
      expect(g.ship).toBe(0);
      expect(groundHeight(world, g.x, g.z)).toBeGreaterThan(1);
      expect(Math.min(...loot.map((c) => Math.hypot(c.x - g.x, c.y - g.z)))).toBeLessThan(14);
    }
    expect(quietWorld().crew).toBeNull();
    const base = createVoyageConfig({});
    const dry = createWorld({ ...base, crew: { ...base.crew, shore: { ...base.crew.shore, enabled: false } } }, 1);
    expect(dry.crew!.actors.every((a) => a.team === 0)).toBe(true);
  });

  test('come for whoever walks up to the chest, hurt them, and go home when they have left', () => {
    const world = voyage();
    const { me, foe, way } = faceOff(world, 40, false);
    const events = run(world, 60 * 6, pirate());
    expect(what(events, foe.id)).toContain('alert');
    expect(what(events, foe.id)).toContain('slash');
    expect(me.hp).toBeLessThan(100);
    // Far off, out of its leash: it walks back to its post.
    const home = foe.mind!.home!;
    me.x = home.x + Math.cos(way) * 400;
    me.z = home.y + Math.sin(way) * 400;
    me.mode = 'away';
    me.busy = 1e9;
    run(world, 60 * 12);
    expect(Math.hypot(foe.x - home.x, foe.z - home.y)).toBeLessThan(7);
  });

  test('the same seed fights the same fight', () => {
    const fight = () => {
      const world = voyage(3);
      const { me, foe } = faceOff(world, 30, false);
      run(world, 60 * 5, pirate({ guard: true }));
      return [me.hp, me.x, me.z, foe.x, foe.z, foe.swing, world.tick];
    };
    expect(fight()).toEqual(fight());
  });
});

describe('the cutlass', () => {
  test('three cuts in a row, the third the heavy one: it throws the enemy back and leaves it seeing stars', () => {
    const world = voyage();
    const { foe } = faceOff(world);
    const f = world.config.crew.fight;
    foe.hp = 200;
    const before = foe.hp;
    const first = tap(world, { act: true }, 14);
    expect(what(first)).toContain('slash');
    expect(foe.hp).toBe(before - f.damage[0]);
    tap(world, { act: true }, 24);
    expect(foe.hp).toBe(before - f.damage[0] - f.damage[1]);
    const spot = placeOf(world, foe);
    const third = tap(world, { act: true }, 24);
    expect(seat(world).swing).toBe(3);
    expect(foe.hp).toBe(before - f.damage[0] - f.damage[1] - f.damage[2]);
    expect(what(third, foe.id)).toContain('hit');
    expect(foe.stun).toBeGreaterThan(0);
    run(world, 30, pirate());
    const after = placeOf(world, foe);
    expect(Math.hypot(after.x - spot.x, after.y - spot.y)).toBeGreaterThan(4);
  });

  test('a sequence left alone too long starts again from the first cut', () => {
    const world = voyage();
    faceOff(world);
    tap(world, { act: true }, 60);
    tap(world, { act: true }, 2);
    expect(seat(world).swing).toBe(1);
  });

  test('cuts nothing behind the back, and nothing out of reach', () => {
    const world = voyage();
    const near = faceOff(world);
    // Turned away by more than the blade turns by itself.
    near.me.face = near.me.prevFace = near.way;
    tap(world, { act: true }, 30);
    expect(near.foe.hp).toBe(maxHpOf(world, near.foe));
    const w2 = voyage();
    const far = faceOff(w2, 20);
    tap(w2, { act: true }, 30);
    expect(far.foe.hp).toBe(maxHpOf(w2, far.foe));
  });

  test('a blade held up stops cuts from the front and nothing from behind', () => {
    const world = voyage();
    const { me, foe, way } = faceOff(world, 6, false);
    // The skeleton cuts; the captain keeps his blade up for a long time.
    const events = run(world, 60 * 5, pirate({ guard: true }));
    expect(what(events, me.id)).toContain('block');
    expect(what(events, me.id)).not.toContain('hit');
    expect(me.hp).toBe(100);
    // Now with his back to it.
    me.face = me.prevFace = way;
    const mind = foe.mind!;
    mind.block = 0;
    const turned = run(world, 60 * 5, pirate({ guard: true }));
    expect(me.hp).toBeLessThan(100);
    expect(what(turned, me.id)).toContain('hit');
  });

  test('raised at the last moment it parries: the one who cut stands stunned and open', () => {
    const world = voyage();
    const { me, foe } = faceOff(world, 6, false);
    const f = world.config.crew.fight;
    // Wait for the cut to begin, then for the moment just before it lands.
    for (let i = 0; i < 600 && foe.swing === 0; i++) run(world, 1, pirate());
    expect(foe.swing).toBeGreaterThan(0);
    const lands = f.hitAt[foe.swing - 1]! * f.foeSlow;
    while (foe.swingT < lands - 0.1) run(world, 1, pirate());
    const events = run(world, 12, pirate({ guard: true }));
    expect(what(events, me.id)).toContain('parry');
    expect(me.hp).toBe(100);
    expect(foe.stun).toBeGreaterThan(0.8);
    // Stunned, it takes the answer without lifting its blade.
    const hp = foe.hp;
    tap(world, { act: true }, 12);
    expect(foe.hp).toBeLessThan(hp);
  });

  test('the third cut beats a guard down, and a shove opens it and sends its owner flying without a scratch', () => {
    const world = voyage();
    // A skeleton that does nothing but hold its blade up.
    const { me, foe } = faceOff(world, 5, false);
    run(world, 2, pirate());
    foe.mind!.block = 1e9;
    run(world, 30, pirate());
    expect(foe.guardT).toBeGreaterThan(0.3);
    const hp = foe.hp;
    const events = [...tap(world, { act: true }, 14), ...tap(world, { act: true }, 24), ...tap(world, { act: true }, 20)];
    expect(me.swing).toBe(3);
    expect(what(events, foe.id).filter((w) => w === 'block').length).toBe(2);
    expect(what(events, foe.id)).toContain('break');
    expect(foe.hp).toBe(hp);
    expect(foe.stun).toBeGreaterThan(0);

    const w2 = voyage();
    const two = faceOff(w2, 5, false);
    run(w2, 2, pirate());
    two.foe.mind!.block = 1e9;
    run(w2, 30, pirate());
    const at = placeOf(w2, two.foe);
    const shoved = [...run(w2, 2, pirate({ guard: true })), ...run(w2, 1, pirate({ guard: true, act: true })), ...run(w2, 40, pirate())];
    expect(what(shoved, two.me.id)).toContain('shove');
    expect(what(shoved, two.foe.id)).toContain('break');
    expect(two.foe.hp).toBe(maxHpOf(w2, two.foe));
    const now = placeOf(w2, two.foe);
    expect(Math.hypot(now.x - at.x, now.y - at.y)).toBeGreaterThan(8);
  });

  test('a dodge is a quick step where the stick points, and a cut that arrives during it meets nobody', () => {
    const world = voyage();
    const { me, foe, way } = faceOff(world, 6, false);
    const f = world.config.crew.fight;
    for (let i = 0; i < 600 && foe.swing === 0; i++) run(world, 1, pirate());
    while (foe.swingT < f.hitAt[foe.swing - 1]! * f.foeSlow - 0.08) run(world, 1, pirate());
    const from = { x: me.x, z: me.z };
    // Sideways.
    const side = { moveX: Math.cos(way + Math.PI / 2), moveY: Math.sin(way + Math.PI / 2) };
    const events = [...run(world, 1, pirate({ ...side, dodge: true })), ...run(world, 14, pirate(side))];
    expect(what(events, me.id)).toContain('dodge');
    expect(what(events, me.id)).not.toContain('hit');
    expect(me.hp).toBe(100);
    expect(Math.hypot(me.x - from.x, me.z - from.z)).toBeGreaterThan(9);
    // Not again at once.
    const again = run(world, 1, pirate({ dodge: true }));
    expect(what(again, me.id)).not.toContain('dodge');
  });
});

describe('the pistol', () => {
  test('is slow to level, has one ball that hits hard, kicks, and takes its time to load again', () => {
    const world = voyage();
    const { me, foe, way } = faceOff(world, 40);
    const f = world.config.crew.fight;
    const aim = way + Math.PI;
    foe.hp = 200;
    const hp = foe.hp;
    const drawn = tap(world, { shoot: true, aim }, 10, { aim });
    expect(what(drawn, me.id)).toContain('aim');
    expect(what(drawn, me.id)).not.toContain('shot');
    expect(foe.hp).toBe(hp);
    const at = { x: me.x, z: me.z };
    const fired = run(world, 20, pirate({ aim }));
    expect(what(fired, me.id)).toContain('shot');
    expect(foe.hp).toBe(hp - f.pistol.damage);
    expect(me.loaded).toBe(false);
    expect(Math.hypot(me.x - at.x, me.z - at.z)).toBeGreaterThan(1);
    // No second ball until the ramrod is done.
    const empty = tap(world, { shoot: true, aim }, 60, { aim });
    expect(what(empty, me.id)).not.toContain('shot');
    const loaded = run(world, Math.ceil(f.pistol.reloadSec * 60), pirate({ aim }));
    expect(what(loaded, me.id)).toContain('loaded');
    const second = tap(world, { shoot: true, aim }, 40, { aim });
    expect(what(second, me.id)).toContain('shot');
    expect(foe.hp).toBe(hp - 2 * f.pistol.damage);
  });

  test('fired at nothing it misses, and a blade held up does not stop a ball', () => {
    const world = voyage();
    const { me, foe, way } = faceOff(world, 40);
    // With his back to it: the pistol levels itself only at who stands more or less in front.
    me.face = me.prevFace = way;
    const wide = tap(world, { shoot: true, aim: way }, 40, { aim: way });
    expect(what(wide, me.id)).toContain('miss');
    expect(foe.hp).toBe(maxHpOf(world, foe));
    const w2 = voyage();
    const two = faceOff(w2, 30);
    two.foe.guardT = 5;
    tap(w2, { shoot: true, aim: two.way + Math.PI }, 40, { aim: two.way + Math.PI });
    expect(two.foe.hp).toBeLessThan(maxHpOf(w2, two.foe));
  });
});

describe('falling in a fight', () => {
  test('a beaten skeleton is gone for good and pays a bounty', () => {
    const world = voyage();
    const { foe } = faceOff(world);
    foe.hp = 10;
    const score = world.score;
    const events = tap(world, { act: true }, 20);
    expect(what(events, foe.id)).toContain('beaten');
    expect(foe.mode).toBe('away');
    expect(world.score).toBe(score + world.config.crew.fight.guards.score);
    run(world, 60 * 20, pirate());
    expect(foe.mode).toBe('away');
  });

  test('one of ours is carried off, puts down what it carried, and is back out of the barrel in full health', () => {
    const world = voyage();
    const { me } = faceOff(world, 6, false);
    const chest = world.crew!.loot[0]!;
    chest.state = 'hauled';
    chest.by = me.id;
    me.haul = chest.id;
    me.hp = 5;
    // Carrying a chest, there is no blade to hide behind.
    let events: GameEvent[] = [];
    for (let i = 0; i < 600 && me.mode !== 'away'; i++) events = [...events, ...run(world, 1, pirate())];
    expect(what(events, me.id)).toContain('down');
    expect(chest.state as string).toBe('ground');
    expect(me.haul).toBe(0);
    expect(world.phase).toBe('running');
    const back = run(world, Math.ceil(world.config.crew.respawnSec * 60) + 120, pirate());
    expect(what(back, me.id)).toContain('back');
    expect(me.ship).toBe(world.player.id);
    expect(me.hp).toBe(100);
  });

  test('wounds close by themselves once the fight is over', () => {
    const world = voyage();
    const { me, foe } = faceOff(world, 40);
    foe.mode = 'away';
    me.hp = 40;
    me.calm = 0;
    run(world, 60 * 3, pirate());
    expect(me.hp).toBe(40);
    run(world, 60 * 6, pirate());
    expect(me.hp).toBeGreaterThan(60);
  });

  test('bones do not swim: a skeleton shoved into the sea is beaten', () => {
    const world = voyage();
    const { foe } = faceOff(world);
    foe.mode = 'swim';
    const events = run(world, 2, pirate());
    expect(what(events, foe.id)).toContain('beaten');
  });
});

describe('the crew', () => {
  test('mates fight whoever of the other side stands on their deck', () => {
    const world = voyage();
    const [foe, ...others] = guardsOf(world);
    for (const o of others) o.mode = 'away';
    const plan = deckOf('player')!;
    // A boarder amidships with no mind of its own.
    foe!.mind = null;
    foe!.ship = world.player.id;
    foe!.x = foe!.prevX = 4;
    foe!.z = foe!.prevZ = -6;
    foe!.y = foe!.prevY = floorAt(plan, 4, -6);
    foe!.hp = 1000;
    const events = run(world, 60 * 8, pirate());
    const mates = world.crew!.actors.filter((a) => a.team === 0 && a.mind);
    expect(mates.some((m) => what(events, m.id).includes('slash'))).toBe(true);
    expect(foe!.hp).toBeLessThan(1000);
  });
});

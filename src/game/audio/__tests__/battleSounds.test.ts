import { expect, test } from 'bun:test';
import { createMatchConfig } from '../../config/gameplay';
import type { Clay } from '../../config/islandKinds';
import { DEFAULT_SETTINGS } from '../../config/settings';
import type { GameEvent } from '../../simulation/types';
import { knockOf } from '../../haptics';
import { createWorld } from '../../simulation/world';
import { BattleSounds, type Cue } from '../battleSounds';

const setup = () => {
  const world = createWorld(createMatchConfig(DEFAULT_SETTINGS), 1);
  const { x, y } = world.player;
  return { world, x, y, sounds: new BattleSounds(world) };
};
const names = (cues: Cue[]) => cues.map((c) => c.name);

test('far bangs are faint, and those of another part of the sea are silent', () => {
  const { x, y, sounds } = setup();
  const blast = (dx: number): GameEvent => ({ type: 'explosion', x: x + dx, y, radius: 90, source: 'barrel', byPlayer: true, chain: 0 });
  const [near] = sounds.cues([blast(100)]);
  const [far] = sounds.cues([blast(900)]);
  expect(near!.volume).toBe(1);
  expect(far!.volume).toBeLessThan(0.6);
  expect(sounds.cues([blast(1600)])).toEqual([]);
});

test('coins in a row climb the scale, and start again after a pause', () => {
  const { world, x, y, sounds } = setup();
  const coin: GameEvent = { type: 'pickupTaken', pickupId: 1, kind: 'coin', x, y, value: 1 };
  const pitch = () => sounds.cues([coin])[0]!.pitch!;
  const first = pitch();
  world.tick += 20;
  expect(pitch()).toBeGreaterThan(first);
  world.tick += 90;
  expect(pitch()).toBe(first);
});

test('a sinking that raises the multiplier is heard once', () => {
  const { x, y, sounds } = setup();
  const scored: GameEvent = { type: 'scored', score: 30, points: 20, multiplier: 2, reason: 'chaser', x, y };
  expect(names(sounds.cues([scored]))).toEqual(['score_point']);
  expect(names(sounds.cues([scored, { type: 'combo', count: 2, multiplier: 2 }]))).toEqual(['score_point']);
});

test('hammers knock while the ship is repaired, and only then', () => {
  const { world, sounds } = setup();
  const knocks = () => {
    let n = 0;
    for (let i = 0; i < 120; i++) {
      world.tick += 1;
      n += sounds.cues([]).length;
    }
    return n;
  };
  expect(knocks()).toBe(0);
  sounds.cues([{ type: 'repairing', island: 0, on: true }]);
  expect(knocks()).toBe(4);
  sounds.cues([{ type: 'repairing', island: 0, on: false, why: 'away' }]);
  expect(knocks()).toBe(0);
});

test('every clay answers a ball in its own voice, and what falls down is louder than what is hit', () => {
  const { x, y, sounds } = setup();
  const hit = (clay: Clay): GameEvent => ({ type: 'islandImpact', x, y, height: 20, clay, island: 0, thing: null, thingId: -1 });
  const fall = (clay: Clay, height: number): GameEvent => ({ type: 'thingBroken', island: 0, thing: 0, kind: 'hut', x, y, height, clay, stage: 2, last: true, angle: 0 });
  const voices = (['sand', 'turf', 'rock', 'stone', 'wood', 'leaf', 'cloth'] as const).map((clay) => sounds.cues([hit(clay)])[0]!);
  expect(new Set(voices.map((v) => JSON.stringify([v.name, v.pitch]))).size).toBe(7);
  expect(sounds.cues([fall('rock', 60)])[0]!.volume!).toBeGreaterThan(voices[2]!.volume!);
  expect(names(sounds.cues([fall('leaf', 12)]))).toEqual([]); // a bush makes no fuss
});

test('running ashore is heard and felt by the player, others only heard', () => {
  const { x, y, sounds } = setup();
  const aground = (kind: 'player' | 'shooter'): GameEvent => ({ type: 'aground', shipId: 1, kind, x, y, speed: 90 });
  expect(sounds.cues([aground('player')])[0]!.volume!).toBeGreaterThan(sounds.cues([aground('shooter')])[0]!.volume!);
  expect(knockOf(aground('player'), { x, y })).toBe(20);
  expect(knockOf(aground('shooter'), { x, y })).toBeNull();
});

test('a hidden chest rings, coins speak for themselves', () => {
  const { x, y, sounds } = setup();
  const found = (loot: 'coins' | 'chest'): GameEvent => ({ type: 'plundered', loot, x, y });
  expect(names(sounds.cues([found('chest')]))).toEqual(['score_point']);
  expect(sounds.cues([found('coins')])).toEqual([]);
});

import { expect, test } from 'bun:test';
import { createMatchConfig } from '../../config/gameplay';
import { DEFAULT_SETTINGS } from '../../config/settings';
import type { GameEvent } from '../../simulation/types';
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

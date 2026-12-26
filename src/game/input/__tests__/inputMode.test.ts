import { describe, expect, test } from 'bun:test';
import { initialMode, isMobileOs, isPlayedKey, nextMode, PadWatcher, startState, type DeviceHints, type InputMode, type InputSignal, type PadLike } from '../inputMode';

const hints = (h: Partial<DeviceHints>): DeviceHints => ({ touchPoints: 0, mobileOs: false, coarse: false, anyCoarse: false, anyFine: true, ...h });
const run = (home: InputMode, ...signals: InputSignal[]) => signals.reduce(nextMode, startState(home));
const tap = (at: number): InputSignal[] => [{ type: 'fingers', count: 1, at }, { type: 'fingers', count: 0, at: at + 50 }];
const drag = (at: number, steps: number, distance: number, every = 16): InputSignal[] => Array.from({ length: steps }, (_, i) => ({ type: 'mouse-move', distance, at: at + i * every }));

test.each([
  ['desktop', {}, 'keyboard'],
  ['touch laptop', { touchPoints: 10, anyCoarse: true }, 'keyboard'],
  ['Windows PC with a coarse primary pointer', { touchPoints: 10, coarse: true, anyCoarse: true }, 'keyboard'],
  ['virtual machine without any pointer', { anyFine: false }, 'keyboard'],
  ['Windows tablet without a keyboard', { touchPoints: 10, coarse: true, anyCoarse: true, anyFine: false }, 'touch'],
  ['phone', { touchPoints: 5, mobileOs: true, coarse: true, anyCoarse: true, anyFine: false }, 'touch'],
  ['Samsung that reports a mouse', { touchPoints: 5, mobileOs: true }, 'touch'],
  ['iPad with a trackpad', { touchPoints: 5, mobileOs: true, coarse: true, anyCoarse: true }, 'touch'],
  ['Android TV', { mobileOs: true, anyFine: false }, 'keyboard'],
] as const)('%s starts with %s', (_name, h, mode) => expect(initialMode(hints(h))).toBe(mode));

test('an iPad that says it is a Mac is a tablet; a Mac is not', () => {
  expect(isMobileOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
  expect(isMobileOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
  expect(isMobileOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 10, false)).toBe(false);
});

describe('the last device wins', () => {
  test('a finger brings the controls back at once; a key, a pad and a click take them away', () => {
    expect(run('keyboard', { type: 'fingers', count: 1, at: 0 }).mode).toBe('touch');
    expect(run('touch', ...tap(0), { type: 'key', at: 60 }).mode).toBe('keyboard');
    expect(run('touch', ...tap(0), { type: 'pad', at: 60 }).mode).toBe('gamepad');
    expect(run('touch', { type: 'mouse-press', at: 5000 }).mode).toBe('mouse');
  });

  test('nothing takes the controls from under a finger', () => {
    const held = run('touch', { type: 'fingers', count: 1, at: 0 }, { type: 'key', at: 10 }, { type: 'pad', at: 2000 }, { type: 'mouse-press', at: 3000 });
    expect(held.mode).toBe('touch');
    expect(nextMode(nextMode(held, { type: 'fingers', count: 0, at: 3100 }), { type: 'key', at: 3110 }).mode).toBe('keyboard');
  });

  test('the mouse a system moves to the finger is ignored', () => {
    expect(run('touch', ...tap(0), { type: 'mouse-press', at: 80 }, ...drag(90, 20, 10)).mode).toBe('touch');
    expect(run('touch', ...tap(0), { type: 'mouse-press', at: 900 }).mode).toBe('mouse');
  });

  test('the mouse has to travel: no jump, no jitter, no slow drift', () => {
    expect(run('touch', { type: 'mouse-move', distance: 900, at: 5000 }).mode).toBe('touch');
    expect(run('touch', ...drag(5000, 12, 1)).mode).toBe('touch');
    expect(run('touch', ...drag(5000, 60, 2, 400)).mode).toBe('touch');
    expect(run('touch', ...drag(5000, 5, 8)).mode).toBe('mouse');
  });

  test('a pad that leaves gives the screen back to the fingers', () => {
    expect(run('touch', { type: 'pad', at: 0 }, { type: 'pad-lost', at: 10 }).mode).toBe('touch');
    expect(run('keyboard', { type: 'pad', at: 0 }, { type: 'pad-lost', at: 10 }).mode).toBe('keyboard');
    expect(run('touch', { type: 'key', at: 0 }, { type: 'pad-lost', at: 10 }).mode).toBe('keyboard');
  });

  test('the same device again changes nothing', () => {
    const s = startState('keyboard');
    expect(nextMode(s, { type: 'key', at: 1 })).toBe(s);
  });
});

test.each([
  ['W', { key: 'w', code: 'KeyW' }, true],
  ['an arrow of a remote control without a code', { key: 'ArrowUp', code: '' }, true],
  ['a held key', { key: 'w', code: 'KeyW', repeat: true }, false],
  ['a letter in the name field', { key: 'w', code: 'KeyW', editable: true }, false],
  ['the on-screen keyboard of Android', { key: 'Unidentified', code: '' }, false],
  ['a letter without a code', { key: 'w', code: '' }, false],
  ['volume', { key: 'AudioVolumeUp', code: 'AudioVolumeUp' }, false],
  ['Alt of Alt+Tab', { key: 'Alt', code: 'AltLeft' }, false],
] as const)('%s: %o counts as playing: %s', (_name, k, played) =>
  expect(isPlayedKey({ repeat: false, isComposing: false, editable: false, ...k })).toBe(played));

describe('gamepad', () => {
  const pad = (axes: number[], pressed: number[] = [], mapping = 'standard'): PadLike[] => [
    { index: 0, connected: true, mapping, axes, buttons: Array.from({ length: 4 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) },
  ];
  test('connected or drifting is not used; each press and each push is, once', () => {
    const w = new PadWatcher();
    expect([pad([0, 0]), pad([0.2, -0.3]), pad([0, 0], [1]), pad([0, 0], [1]), pad([0, 0]), pad([0.9, 0]), pad([0.9, 0]), pad([0.4, 0]), pad([0.9, 0]), pad([0, 0]), pad([-0.8, 0])].map((p) => w.sample(p)))
      .toEqual([false, false, true, false, false, true, false, false, false, false, true]);
  });
  test('the press that reveals a standard pad counts; an unknown device resting at -1 does not', () => {
    expect(new PadWatcher().sample(pad([0, 0], [0]))).toBe(true);
    const w = new PadWatcher();
    expect([w.sample(pad([-1, -1], [], '')), w.sample(pad([-1, -1], [], ''))]).toEqual([false, false]);
  });
  test('an empty slot is skipped', () => expect(new PadWatcher().sample([null])).toBe(false));
});

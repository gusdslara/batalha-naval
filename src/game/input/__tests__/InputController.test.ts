import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { InputController } from '../InputController';

type Handler = (event: unknown) => void;
class FakeTarget {
  private readonly handlers = new Map<string, Set<Handler>>();
  addEventListener(type: string, handler: Handler) {
    this.handlers.set(type, (this.handlers.get(type) ?? new Set()).add(handler));
  }
  removeEventListener(type: string, handler: Handler) {
    this.handlers.get(type)?.delete(handler);
  }
  emit(type: string, event: object = {}) {
    let prevented = false;
    for (const handler of [...(this.handlers.get(type) ?? [])]) handler({ target: null, preventDefault: () => (prevented = true), ...event });
    return prevented;
  }
  count() {
    return [...this.handlers.values()].reduce((n, set) => n + set.size, 0);
  }
}

const scope = globalThis as unknown as Record<string, unknown>;
const saved = Object.fromEntries(['window', 'HTMLElement', 'navigator'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let page: FakeTarget;
let sea: FakeTarget;
let input: InputController;
let pauses: number;
let pads: unknown[];

beforeEach(() => {
  page = new FakeTarget();
  sea = new FakeTarget();
  pauses = 0;
  pads = [];
  scope.window = page;
  scope.HTMLElement ??= class {};
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  input = new InputController(() => pauses++);
  input.attachMouseTarget(sea as unknown as HTMLElement);
  input.enable();
});
afterEach(() => input.destroy());
afterAll(() => {
  for (const [key, descriptor] of Object.entries(saved)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete scope[key];
  }
});

const pad = (options: { pressed?: number[]; axes?: number[]; mapping?: string; index?: number } = {}) => ({
  connected: true,
  index: options.index ?? 0,
  mapping: options.mapping ?? 'standard',
  axes: options.axes ?? [0, 0],
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: options.pressed?.includes(i) ?? false, value: options.pressed?.includes(i) ? 1 : 0 })),
});
const click = (button = 0) => {
  const prevented = sea.emit('mousedown', { button });
  page.emit('mouseup', { button });
  return prevented;
};

describe('short taps', () => {
  test('a click, a key tap and a touch tap between two steps each fire exactly once', () => {
    click();
    expect(input.read().fireFront).toBe(true);
    expect(input.read().fireFront).toBe(false);
    page.emit('keydown', { code: 'Space' });
    page.emit('keyup', { code: 'Space' });
    expect(input.read().fireFront).toBe(true);
    expect(input.read().fireFront).toBe(false);
    input.setTouch('fireLeft', true);
    input.setTouch('fireLeft', false);
    expect(input.read().fireLeft).toBe(true);
    expect(input.read().fireLeft).toBe(false);
  });

  test('steering taps are not remembered and a pause forgets pending shots', () => {
    page.emit('keydown', { code: 'KeyA' });
    page.emit('keyup', { code: 'KeyA' });
    expect(input.read().turnLeft).toBe(false);
    click();
    input.disable();
    input.enable();
    expect(input.read().fireFront).toBe(false);
  });

  test('holding keeps firing until the release', () => {
    sea.emit('mousedown', { button: 0 });
    expect([input.read().fireFront, input.read().fireFront]).toEqual([true, true]);
    page.emit('mouseup', { button: 0 });
    expect(input.read().fireFront).toBe(false);
  });
});

describe('mouse', () => {
  test('the mouse events a touch generates do not fire; a real mouse afterwards does', () => {
    page.emit('pointerdown', { pointerType: 'touch' });
    click();
    expect(input.read().fireFront).toBe(false);
    page.emit('pointerdown', { pointerType: 'mouse' });
    click();
    expect(input.read().fireFront).toBe(true);
  });

  test('a second button works while the first is held', () => {
    page.emit('pointerdown', { pointerType: 'mouse' });
    sea.emit('mousedown', { button: 0 });
    sea.emit('mousedown', { button: 2 });
    expect(input.read()).toMatchObject({ fireFront: true, fireRight: true, fireLeft: false });
  });

  test('the Back and Forward buttons stay with the browser', () => {
    expect(click(3)).toBe(false);
    expect(click(4)).toBe(false);
    expect(input.read()).toMatchObject({ fireLeft: false, fireRight: false });
  });

  test('nothing keeps listening after destroy', () => {
    input.destroy();
    expect(page.count() + sea.count()).toBe(0);
  });
});

describe('gamepad', () => {
  test.each([
    [0, 'fireFront'], [2, 'fireFront'], [7, 'fireFront'],
    [4, 'fireLeft'], [6, 'fireLeft'],
    [5, 'fireRight'], [1, 'fireRight'],
    [12, 'forward'], [14, 'turnLeft'], [15, 'turnRight'],
  ] as const)('button %i is only %s', (button, control) => {
    pads = [pad({ pressed: [button] })];
    const state = input.read();
    const on = Object.entries(state).filter(([, value]) => value === true).map(([key]) => key);
    expect(on).toEqual([control]);
  });

  test('Start pauses once per press, and only from the poll outside the simulation step', () => {
    pads = [pad({ pressed: [9] })];
    input.read();
    expect(pauses).toBe(0);
    input.pollGamepadPause();
    input.pollGamepadPause();
    expect(pauses).toBe(1);
    pads = [pad()];
    input.pollGamepadPause();
    pads = [pad({ pressed: [9] })];
    input.pollGamepadPause();
    expect(pauses).toBe(2);
  });

  test('an unknown device resting at -1 does not steer; a standard pad is preferred', () => {
    pads = [pad({ mapping: '', axes: [-1, -1] })];
    expect(input.read()).toMatchObject({ forward: false, turnLeft: false });
    pads = [pad({ mapping: '', axes: [0, 0] })];
    input.read();
    pads = [pad({ mapping: '', axes: [-1, -1] })];
    expect(input.read()).toMatchObject({ forward: true, turnLeft: true }); // seen at rest: it is a real stick
    pads = [pad({ mapping: '', axes: [-1, -1] }), null, pad({ index: 2, axes: [1, 0] })];
    expect(input.read()).toMatchObject({ forward: false, turnLeft: false, turnRight: true });
  });
});

describe('a pirate on foot (voyage)', () => {
  beforeEach(() => {
    input.crewMode = true;
  });

  test('outside a voyage the hands tell a pirate nothing, and F, S and Tab stay free', () => {
    input.crewMode = false;
    expect(page.emit('keydown', { code: 'KeyF' })).toBe(false);
    expect(page.emit('keydown', { code: 'KeyS' })).toBe(false);
    expect(page.emit('keydown', { code: 'Tab' })).toBe(false);
    page.emit('keydown', { code: 'KeyW' });
    expect(input.readCrew()).toMatchObject({ x: 0, y: 0, use: false, jump: false, swap: false });
  });

  test('W/A/S/D and the arrows walk as the screen shows, and never faster on a diagonal', () => {
    page.emit('keydown', { code: 'KeyW' });
    expect(input.readCrew()).toMatchObject({ x: 0, y: 1 });
    page.emit('keydown', { code: 'ArrowRight' });
    const diagonal = input.readCrew();
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 6);
    page.emit('keyup', { code: 'KeyW' });
    page.emit('keyup', { code: 'ArrowRight' });
    page.emit('keydown', { code: 'KeyS' });
    expect(input.readCrew()).toMatchObject({ x: 0, y: -1 });
  });

  test('the old bindings keep working for the ship at the same time', () => {
    page.emit('keydown', { code: 'KeyW' });
    page.emit('keydown', { code: 'Space' });
    page.emit('keydown', { code: 'ShiftLeft' });
    const ship = input.read();
    expect(ship).toMatchObject({ forward: true, fireFront: true, ability: true });
    expect(input.readCrew()).toMatchObject({ y: 1, jump: true, run: true });
  });

  test('a short tap on F, Tab or V between two steps is seen exactly once', () => {
    for (const code of ['KeyF', 'Tab', 'KeyV']) {
      expect(page.emit('keydown', { code })).toBe(true);
      page.emit('keyup', { code });
    }
    expect(input.readCrew()).toMatchObject({ use: true, swap: true, camera: true });
    expect(input.readCrew()).toMatchObject({ use: false, swap: false, camera: false });
  });

  test('a held Tab swaps once, not on every step', () => {
    page.emit('keydown', { code: 'Tab' });
    expect(input.readCrew().swap).toBe(true);
    page.emit('keydown', { code: 'Tab', repeat: true });
    expect(input.readCrew().swap).toBe(false);
  });

  test('gamepad: the stick walks, A jumps, X is the context button and no longer fires the bow gun, Back swaps once', () => {
    pads = [pad({ axes: [0.9, -0.1, 0, 0], pressed: [0, 2, 8] })];
    const hands = input.readCrew();
    expect(hands.x).toBeGreaterThan(0.8);
    expect(hands).toMatchObject({ jump: true, use: true, swap: true });
    expect(input.readCrew().swap).toBe(false);
    pads = [pad({ pressed: [2] })];
    expect(input.read().fireFront).toBe(false);
    input.crewMode = false;
    expect(input.read().fireFront).toBe(true);
  });

  test('gamepad: the right stick turns the camera; Q and E do it on a keyboard', () => {
    pads = [pad({ axes: [0, 0, 1, 0] })];
    expect(input.takeLook(0.1).yaw).toBeGreaterThan(0.2);
    pads = [];
    expect(input.takeLook(0.1).yaw).toBe(0);
    page.emit('keydown', { code: 'KeyQ' });
    expect(input.takeLook(0.1).yaw).toBeLessThan(-0.2);
  });

  test('touch: the stick walks, a button is seen even when it is let go before the step, and a drag turns the camera once', () => {
    input.setTouchMove(0, 1);
    input.setCrewTouch('jump', true);
    input.setCrewTouch('jump', false);
    expect(input.readCrew()).toMatchObject({ y: 1, jump: true });
    expect(input.readCrew().jump).toBe(false);
    input.addLook(0.3, -0.1);
    expect(input.takeLook(0)).toEqual({ yaw: 0.3, pitch: -0.1 });
    expect(input.takeLook(0)).toEqual({ yaw: 0, pitch: 0 });
  });

  test('disabled (paused): nothing gets through, and nothing is left held afterwards', () => {
    page.emit('keydown', { code: 'KeyW' });
    input.setTouchMove(1, 0);
    input.disable();
    expect(input.readCrew()).toMatchObject({ x: 0, y: 0 });
    input.enable();
    expect(input.readCrew()).toMatchObject({ x: 0, y: 0 });
  });
});

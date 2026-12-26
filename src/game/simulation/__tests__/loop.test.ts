import { expect, test } from 'bun:test';
import { FixedStepLoop, MAX_FRAME_MS } from '../FixedStepLoop';
import { createMatchConfig } from '../../config/gameplay';
import { EMPTY_INPUT } from '../types';
import { createWorld, STEP_MS, stepWorld, stepWrecks } from '../world';

test('frame-rate independence: 60, 120 and 144 Hz produce the same number of steps', () => {
  const stepsFor = (hz: number) => {
    let steps = 0;
    const loop = new FixedStepLoop(() => steps++);
    for (let i = 0; i < hz * 2; i++) loop.advance(1000 / hz);
    return steps;
  };
  expect(Math.abs(stepsFor(60) - 120)).toBeLessThanOrEqual(1);
  expect(Math.abs(stepsFor(120) - 120)).toBeLessThanOrEqual(1);
  expect(Math.abs(stepsFor(144) - 120)).toBeLessThanOrEqual(1);
});

test('long gaps are clamped and reset() discards accumulated time', () => {
  let steps = 0;
  const loop = new FixedStepLoop(() => steps++);
  loop.advance(5000);
  expect(steps).toBeLessThanOrEqual(Math.ceil(MAX_FRAME_MS / STEP_MS));
  loop.advance(STEP_MS * 0.9);
  loop.reset();
  steps = 0;
  loop.advance(STEP_MS * 0.2);
  expect(steps).toBe(0);
});

test.each([60, 90, 144])('at %i Hz ships that survive the match lie still once time is up', (hz) => {
  const world = createWorld(createMatchConfig({ sessionTimeSec: 60, spawnIntervalSec: 5 }, { playerMaxHp: 1e6 }), 3);
  const loop = new FixedStepLoop(() => {
    if (world.phase === 'ended') stepWrecks(world);
    else stepWorld(world, { ...EMPTY_INPUT, choose: 0, steer: { heading: (world.tick / 40) % 6, thrust: 1 } });
  });
  const drawn: Array<Array<{ x: number; y: number }>> = [];
  for (let frame = 0; frame < hz * 62; frame++) {
    loop.advance(1000 / hz + Math.sin(frame) * 0.3);
    if (world.phase !== 'ended') continue;
    // The same interpolation as BattleRenderer.syncShip.
    drawn.push([world.player, ...world.enemies].filter((s) => s.alive).map((s) => ({ x: s.prevX + (s.x - s.prevX) * loop.alpha, y: s.prevY + (s.y - s.prevY) * loop.alpha })));
  }
  expect(world.player.alive).toBe(true);
  expect(world.player.speed).toBeGreaterThan(20);
  expect(drawn.length).toBeGreaterThan(hz);
  for (const ships of drawn) expect(ships).toEqual(drawn[0]!);
});

test('a pause from inside a step drops the rest of the frame and never draws backwards', () => {
  let steps = 0;
  const loop: FixedStepLoop = new FixedStepLoop(() => {
    steps++;
    loop.reset();
  });
  expect(loop.advance(60)).toBe(1);
  expect(steps).toBe(1);
  expect(loop.alpha).toBe(0);
});

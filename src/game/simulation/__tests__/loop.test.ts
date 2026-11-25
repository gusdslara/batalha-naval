import { expect, test } from 'bun:test';
import { FixedStepLoop, MAX_FRAME_MS } from '../FixedStepLoop';
import { STEP_MS } from '../world';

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

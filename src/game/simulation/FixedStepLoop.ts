import { STEP_MS } from './world';

/** Longest frame gap that is simulated; anything longer (tab switch, debugger) is dropped. */
export const MAX_FRAME_MS = 100;
const MAX_STEPS_PER_FRAME = 6;

/**
 * Fixed-timestep accumulator: converts variable frame deltas into whole 60 Hz simulation steps.
 * `alpha` is the leftover fraction, used by the renderer to interpolate poses.
 */
export class FixedStepLoop {
  private accumulator = 0;
  alpha = 0;

  constructor(private readonly step: () => void) {}

  /** Returns the number of steps simulated for this frame. */
  advance(deltaMs: number): number {
    this.accumulator += Math.min(Math.max(deltaMs, 0), MAX_FRAME_MS);
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < MAX_STEPS_PER_FRAME) {
      this.accumulator -= STEP_MS; // before the step: a pause inside it resets the time to zero, not below
      this.step();
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0; // spiral-of-death guard
    this.alpha = this.accumulator / STEP_MS;
    return steps;
  }

  /** Called on pause/resume so no time accumulated while paused is ever simulated. */
  reset() {
    this.accumulator = 0;
    this.alpha = 0;
  }
}

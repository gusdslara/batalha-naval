/** The simulation advances in fixed steps; results are identical on 60/120/144 Hz displays. */
export const STEP_SEC = 1 / 60;
export const STEP_MS = 1000 / 60;

/** Whole steps in a number of seconds: timers are counted in steps, so they never drift. */
export const stepsIn = (seconds: number) => Math.round(seconds / STEP_SEC);

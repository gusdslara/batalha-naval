export const TAU = Math.PI * 2;

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

/** Wraps an angle to [-π, π). */
export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

export const angleTo = (fromX: number, fromY: number, toX: number, toY: number) => Math.atan2(toY - fromY, toX - fromX);

export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;

export const approach = (value: number, target: number, maxDelta: number) =>
  value < target ? Math.min(value + maxDelta, target) : Math.max(value - maxDelta, target);

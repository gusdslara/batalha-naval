/** Fabric swatches used by the renderer (mirrors the CSS tokens in ui/theme.css). */
export const FELT = {
  ocean: 0x3aa3c2,
  shallows: 0x7cc8d6,
  /** Sandbank just under the water, next to a beach. */
  bank: 0xa6dde2,
  thread: 0xf3e4c4,
  threadDark: 0x2a1c14,
  red: 0xc8463c,
  amber: 0xe2a83c,
  green: 0x6aa84f,
  smoke: 0x55504a,
  foam: 0xe9f6f6,
} as const;

/** Live ships show stages 0-2 by remaining health; stage 3 is the charred wreck. */
export function damageStage(hp: number, maxHp: number, alive: boolean): 0 | 1 | 2 | 3 {
  if (!alive) return 3;
  const ratio = hp / maxHp;
  return ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
}

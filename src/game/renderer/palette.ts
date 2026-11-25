/** Fabric swatches used by the renderer (mirrors the CSS tokens in ui/theme.css). */
export const FELT = {
  table: 0x3a2a1e,
  ocean: 0x3aa3c2,
  shallows: 0x7cc8d6,
  thread: 0xf3e4c4,
  threadDark: 0x2a1c14,
  red: 0xc8463c,
  amber: 0xe2a83c,
  green: 0x6aa84f,
  smoke: 0x55504a,
  foam: 0xe9f6f6,
} as const;

/** Kenney ship colours: N, N+6, N+12, N+18 are the same ship at increasing damage. */
export const SHIP_COLOR = { player: 5, chaser: 2, shooter: 3 } as const;

export const shipFrame = (color: number, stage: 0 | 1 | 2 | 3) => `ship_${color + stage * 6}`;

/** Live ships show stages 0-2 by remaining health; stage 3 is the charred wreck. */
export function damageStage(hp: number, maxHp: number, alive: boolean): 0 | 1 | 2 | 3 {
  if (!alive) return 3;
  const ratio = hp / maxHp;
  return ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
}

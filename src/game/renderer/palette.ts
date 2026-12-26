/** Clays used by the renderer (the interface has its own in ui/theme.css). */
export const CLAY = {
  ocean: 0x3a9fc0,
  cream: 0xfaf0d8,
  crumb: 0xc08a54,
  red: 0xdf3f30,
  amber: 0xf2b53a,
  green: 0x74b944,
  smoke: 0x7a7370,
  ash: 0xd8cfc2,
  foam: 0xf6f3ea,
  sand: 0xe8c48c,
} as const;

/** Live ships show stages 0-2 by remaining health; stage 3 is the charred wreck. */
export function damageStage(hp: number, maxHp: number, alive: boolean): 0 | 1 | 2 | 3 {
  if (!alive) return 3;
  const ratio = hp / maxHp;
  return ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
}

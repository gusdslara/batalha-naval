/** Sticks of clay of the interface. Mirrors the tokens in theme.css. */
export const DYE = {
  navy: 0x2b4a86,
  deep: 0x1d2f58,
  wood: 0x84512f,
  brass: 0xe9a930,
  red: 0xb93a2f,
  green: 0x6fb040,
  cream: 0xf6e6c4,
  ink: 0x2a1a12,
  /** A button that cannot be pressed: old clay, gone grey. */
  idle: 0x574f62,
  /** The last seconds of a match: cream letters need a darker red. */
  alarm: 0x8e2a22,
} as const;
export type Dye = keyof typeof DYE;

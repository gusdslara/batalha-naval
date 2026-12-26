import type { Mask } from '../../../clay/kiln';
import { Model } from '../../../clay/shape';

/** Characters of damage numbers, points and warnings. */
export const GLYPHS = '0123456789+-!';
const FONT = '700 96px Fredoka';
/** Pixels per unit of the outline, and half its size in units. */
const DENSITY = 4;
const HALF = { x: 15, z: 16 };
const EM = 96 / DENSITY;

/** The digits are rolled along the game font; without it they fall back to the system one. */
export const fontReady = () => Promise.race([document.fonts.load(FONT, GLYPHS).catch(() => []), new Promise((resolve) => setTimeout(resolve, 3000))]);

export function glyphOutline(char: string): { mask: Mask; advance: number } {
  const canvas = document.createElement('canvas');
  const width = (canvas.width = HALF.x * 2 * DENSITY);
  const height = (canvas.height = HALF.z * 2 * DENSITY);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.font = FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  // Fatter than the font: rolled coils, not strokes of a pen.
  g.lineWidth = 7;
  g.fillText(char, width / 2, height / 2 + 4);
  g.strokeText(char, width / 2, height / 2 + 4);
  const { data } = g.getImageData(0, 0, width, height);
  return {
    mask: { width, height, data: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4 + 3]!) },
    advance: (g.measureText(char).width / 96) * EM + 1.5,
  };
}

/** A letter on its dark backing: readable over sand, foam and fire. */
export function glyphModel(grain: number): Model {
  const m = new Model(grain);
  m.part(1, 0.35, 7).glyph([HALF.x, 3, HALF.z], 2.4, DENSITY, 0xffffff, { at: [0, 3, 0] });
  return m;
}

import { Collage } from './collage';
import { handCut, roundRect, type Pt } from './shapes';

/** The sign of the game: letters cut one by one and laid on a sewn banner. */
export interface TitleLayout {
  width: number;
  height: number;
  /** One entry per row: text, middle of the row, font size. */
  rows: ReadonlyArray<{ text: string; y: number; size: number; spacing: number }>;
}
const CREAM = 0xf5e8cc;
const RED = 0xc0453a;
/** Clear cloth between the stitches and the outermost letters. */
const CLEAR = 13;

/** Wide and low (3:1), for landscape phones and narrow columns. */
export const TITLE_WIDE: TitleLayout = { width: 420, height: 124, rows: [{ text: 'PIRATE BATTLE', y: 58, size: 41, spacing: 2 }] };
/** Two rows with much larger letters, for portrait and desktop menus. */
export const TITLE_STACKED: TitleLayout = {
  width: 384,
  height: 200,
  rows: [{ text: 'PIRATE', y: 63, size: 72, spacing: 5 }, { text: 'BATTLE', y: 128, size: 72, spacing: 5 }],
};

/** Needs the Fredoka font loaded. */
export function bakeTitle({ width, height, rows }: TitleLayout, unit: number): HTMLCanvasElement {
  const c = new Collage(width, height, unit);
  const k = Math.min(1.4, 0.7 + unit * 0.3);
  const probe = document.createElement('canvas').getContext('2d')!;
  const set = rows.map((row) => {
    probe.font = `700 ${row.size}px Fredoka`;
    const widths = [...row.text].map((ch) => probe.measureText(ch).width);
    return { ...row, widths, total: widths.reduce((sum, w) => sum + w + row.spacing, 0) - row.spacing };
  });
  const middle = width / 2;
  const half = Math.min(middle - 16, Math.max(...set.map((row) => row.total)) / 2 + CLEAR + 9);
  const top = 13;
  const bottom = height - 22;
  // Ribbon ends folded behind the plate.
  for (const s of [-1, 1]) {
    const tail: Pt[] = [[half - 14, top + 32], [middle - 5, top + 32], [middle - 18, (top + 32 + bottom + 9) / 2], [middle - 5, bottom + 9], [half - 14, bottom + 9]];
    c.piece(tail.map(([x, y]): Pt => [middle + s * x, y]), { color: 0x8d3029, seed: 60 + s, lift: 3 * unit, thick: 2 * unit, fuzz: 0.6 * k, strays: 0.01 });
  }
  c.piece(handCut(roundRect(middle - half, top, half * 2, bottom - top, 22), 1.1, 60, 62), { color: RED, seed: 62, lift: 6 * unit, thick: 3 * unit, fuzz: 0.65 * k, strays: 0.01 });
  c.sew(roundRect(middle - half + 7, top + 7, half * 2 - 14, bottom - top - 14, 16), { color: 0xf0e2c2, width: 2 * unit, dash: 7.5 * unit, gap: 5.5 * unit, seed: 2 });
  let seed = 70;
  for (const row of set) {
    let x = middle - row.total / 2;
    [...row.text].forEach((ch, i) => {
      const w = row.widths[i]!;
      if (ch !== ' ') {
        const drop = Math.cos(seed * 1.7) * row.size * 0.025;
        c.stencil(x - 6, row.y - row.size * 0.72, w + 12, row.size * 1.44, (g) => {
          g.translate(x + w / 2, row.y + drop);
          g.rotate(Math.sin(seed * 2.4) * 0.045);
          g.font = `700 ${row.size}px Fredoka`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(ch, 0, 0);
          // A heavier cut than the font: thin strokes would drown in their own fringe.
          g.lineJoin = 'round';
          g.lineWidth = row.size * 0.045;
          g.strokeText(ch, 0, 0);
        }, { color: CREAM, seed, lift: 2.6 * unit, thick: 1.8 * unit, fuzz: 0.3 * k, strays: 0.01 });
        seed += 1;
      }
      x += w + row.spacing;
    });
  }
  return c.canvas;
}

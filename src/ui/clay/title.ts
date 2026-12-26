import type { Kiln } from '../../clay/kiln';
import { Board, fill, slab } from './board';

/** The sign of the game: fat letters rolled one by one and pressed onto a slab. */
export interface TitleLayout {
  width: number;
  height: number;
  /** One entry per row: text, middle of the row, font size. */
  rows: ReadonlyArray<{ text: string; y: number; size: number; spacing: number }>;
}
const CREAM = 0xf8e9c8;
const GOLD = 0xf0b23c;
const RED = 0xc53f33;
/** Clear clay between the edge of the slab and the outermost letters. */
const CLEAR = 13;

/** Wide and low (3:1), for landscape phones and narrow columns. */
export const TITLE_WIDE: TitleLayout = { width: 420, height: 124, rows: [{ text: 'BATALHA NAVAL', y: 58, size: 38, spacing: 2 }] };
/** Two rows with much larger letters, for portrait and desktop menus. */
export const TITLE_STACKED: TitleLayout = {
  width: 384,
  height: 200,
  rows: [{ text: 'BATALHA', y: 61, size: 64, spacing: 4 }, { text: 'NAVAL', y: 128, size: 76, spacing: 7 }],
};

/** Needs the Fredoka font loaded. */
export function bakeTitle(kiln: Kiln, { width, height, rows }: TitleLayout, unit: number): HTMLCanvasElement {
  const board = new Board(kiln, width, height, unit);
  const probe = document.createElement('canvas').getContext('2d')!;
  const set = rows.map((row) => {
    probe.font = `700 ${row.size}px Fredoka`;
    const widths = [...row.text].map((ch) => probe.measureText(ch).width);
    return { ...row, widths, total: widths.reduce((sum, w) => sum + w + row.spacing, 0) - row.spacing };
  });
  const middle = width / 2;
  const half = Math.min(middle - 16, Math.max(...set.map((row) => row.total)) / 2 + CLEAR + 9);
  const top = 11;
  const bottom = height - 20;
  // Ribbon ends tucked under the slab.
  for (const s of [-1, 1]) {
    const tail = [[half - 14, top + 32], [middle - 5, top + 30], [middle - 18, (top + 32 + bottom + 9) / 2], [middle - 5, bottom + 11], [half - 14, bottom + 9]] as const;
    board.press((g) => {
      const points = tail.map(([x, y]) => [middle + s * x, y] as const);
      fill(g, points);
      g.lineWidth = 5;
      g.stroke();
    }, { color: 0x8f2c26, seed: 60 + s, edge: 6, lift: 2, lump: 1.4 });
  }
  board.press((g) => fill(g, slab(middle - half, top, half * 2, bottom - top, 24, top + 30, 1.6)), { color: RED, seed: 63, edge: 13, skin: 4.6, tile: 215, lump: 2.4, spacing: 46, lift: 5 });
  let seed = 70;
  set.forEach((row, line) => {
    let x = middle - row.total / 2;
    [...row.text].forEach((ch, i) => {
      const w = row.widths[i]!;
      if (ch !== ' ') {
        const drop = Math.cos(seed * 1.7) * row.size * 0.03;
        board.press((g) => {
          g.translate(x + w / 2, row.y + drop);
          g.rotate(Math.sin(seed * 2.4) * 0.06);
          g.font = `700 ${row.size}px Fredoka`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.lineWidth = row.size * 0.075;
          g.fillText(ch, 0, 0);
          g.strokeText(ch, 0, 0);
        }, { color: line === 1 ? GOLD : CREAM, seed, edge: row.size * 0.125, skin: row.size * 0.035, tile: 120, lump: row.size * 0.02, spacing: row.size * 0.32, lift: row.size * 0.05 });
        seed += 1;
      }
      x += w + row.spacing;
    });
  });
  return board.canvas;
}

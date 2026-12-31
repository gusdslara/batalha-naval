import { Kiln } from '../src/clay/kiln';
import { Board, fill, lump, slab } from '../src/ui/clay/board';
import { DYE } from '../src/ui/clay/dye';
import { bakeTitle, TITLE_STACKED } from '../src/ui/clay/title';

/** Runs inside the page opened by opening.ts: the pieces of clay that lie over the film, the way the game presses its own. */
async function drawPieces(wasm: string, font: string) {
  const kiln = await Kiln.open(Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0)));
  document.fonts.add(await new FontFace('Fredoka', Uint8Array.from(atob(font), (c) => c.charCodeAt(0)), { weight: '700' }).load());
  const unit = 2;

  // The board of the loading screen: ten hollows in a sheet of navy clay, and room for a line of text below.
  const [w, h] = [340, 116];
  const plate = new Board(kiln, w, h, unit);
  plate.press((g) => fill(g, slab(8, 8, w - 16, h - 18, 26, 40, 2)), { color: DYE.navy, seed: 9, edge: 13, skin: 3.4, lump: 2.4, spacing: 60, tile: 300, lift: 5 });
  for (let i = 0; i < 10; i++) {
    plate.press((g) => fill(g, lump(35 + i * 30, 38, 12.5, 0.4, i)), { color: 0x1b2c55, seed: 30 + i, edge: 6, swell: -0.62, skin: 1.2, lump: 0.6, spacing: 12 });
  }

  const coin = new Board(kiln, 32, 32, unit, 16, 16);
  coin.press((g) => fill(g, lump(0, 0, 11.6, 0.35, 5)), { color: DYE.brass, seed: 51, edge: 5.5, skin: 1.6, lump: 0.7, spacing: 9, tile: 90, lift: 1.6 });
  coin.press((g) => fill(g, lump(0, 0, 7.4, 0.25, 8)), { color: DYE.brass, seed: 52, edge: 2.6, swell: -0.4, skin: 1.4, lump: 0.5, spacing: 7, tile: 90 });

  const button = new Board(kiln, 220, 68, unit);
  button.press((g) => fill(g, slab(8, 7, 204, 50, 21, 34, 1.7)), { color: DYE.brass, seed: 12, edge: 13, skin: 3.4, lump: 2, spacing: 44, tile: 230, lift: 4 });

  return Object.fromEntries(
    Object.entries({ sign: bakeTitle(kiln, TITLE_STACKED, unit), plate: plate.canvas, coin: coin.canvas, button: button.canvas }).map(([name, canvas]) => [name, canvas.toDataURL('image/webp', 0.86)]),
  );
}

Object.assign(window, { drawPieces });

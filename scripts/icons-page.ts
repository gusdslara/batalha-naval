import { Kiln } from '../src/clay/kiln';
import { Board, fill, slab } from '../src/ui/clay/board';

/** Runs inside the page opened by icons.ts: the app icon as pieces of clay, `size` pixels wide. */
async function drawIcon(wasm: string, size: number, maskable: boolean) {
  const kiln = await Kiln.open(Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0)));
  const unit = size / 512;
  // Launchers may cut a maskable icon down to its middle 80 %.
  const board = new Board(kiln, 512, 512, unit);
  if (maskable) board.press((g) => g.fillRect(-40, -40, 592, 592), { color: 0x2f8db4, seed: 1, edge: 1, skin: 9, tile: 420, lump: 5, spacing: 130 });
  else board.press((g) => fill(g, slab(6, 6, 500, 500, 112, 130, 3)), { color: 0x2f8db4, seed: 1, edge: 46, skin: 9, tile: 420, lump: 5, spacing: 130 });
  const k = maskable ? 0.74 : 0.94;
  const at = (draw: (g: CanvasRenderingContext2D) => void) => (g: CanvasRenderingContext2D) => {
    g.translate(256, 256);
    g.scale(k, k);
    draw(g);
  };
  const wave = (y: number) => at((g) => {
    g.lineWidth = 34;
    g.beginPath();
    for (let x = -176; x <= 176; x += 8) g.lineTo(x, y + Math.sin(x / 34) * 9);
    g.stroke();
  });
  const piece = { skin: 5, tile: 300, lump: 2, spacing: 60 };
  board.press(at((g) => {
    g.lineWidth = 24;
    g.beginPath();
    g.moveTo(-6, -166);
    g.lineTo(-6, 70);
    g.stroke();
  }), { ...piece, color: 0x84512f, seed: 3, edge: 12, lift: 8 });
  const cloth = (points: Array<[number, number]>) => at((g) => {
    fill(g, points);
    g.lineWidth = 26;
    g.stroke();
  });
  board.press(cloth([[24, -140], [138, 34], [24, 34]]), { ...piece, color: 0xfaf0d8, seed: 4, edge: 20, lift: 10 });
  board.press(cloth([[-40, -96], [-40, 34], [-116, 34]]), { ...piece, color: 0xc53f33, seed: 5, edge: 20, lift: 10 });
  board.press(at((g) => {
    fill(g, [[-150, 78], [150, 78], [104, 146], [-104, 146]]);
    g.lineWidth = 40;
    g.stroke();
  }), { ...piece, color: 0xe9a930, seed: 6, edge: 34, lift: 12 });
  board.press(wave(176), { ...piece, color: 0x9fdce6, seed: 7, edge: 17, lift: 8 });
  return board.canvas.toDataURL('image/png');
}

Object.assign(window, { drawIcon });

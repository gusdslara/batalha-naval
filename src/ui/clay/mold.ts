import type { Attachment } from 'svelte/attachments';
import { kilnNow } from '../../clay/loadKiln';
import type { Kiln } from '../../clay/kiln';
import { Board, fill, slab } from './board';
import { density } from './density';
import { DYE, type Dye } from './dye';

/** Room around a piece for its uneven edge, in CSS px. theme.css mirrors it as --lip-out. */
export const PAD = 14;

interface Form {
  radius: number;
  /** Radius of the rounded edge. */
  edge: number;
  skin: number;
  lump: number;
  spacing: number;
  /** Size of the fingerprints: large sheets were flattened with the whole hand. */
  tile: number;
  uneven: number;
  /** Most degrees the piece was laid down crooked. */
  tilt: number;
  /** Most device pixels to spend on one piece. */
  budget: number;
}

const FORMS = {
  panel: { radius: 27, edge: 14, skin: 3.4, lump: 3, spacing: 74, tile: 330, uneven: 2.4, tilt: 0.22, budget: 620_000 },
  button: { radius: 21, edge: 13, skin: 3.4, lump: 2, spacing: 44, tile: 230, uneven: 1.7, tilt: 0.45, budget: 400_000 },
  plate: { radius: 20, edge: 10, skin: 2.4, lump: 1.3, spacing: 36, tile: 210, uneven: 1.3, tilt: 0.5, budget: 300_000 },
  key: { radius: 9, edge: 6, skin: 1.6, lump: 0.8, spacing: 16, tile: 120, uneven: 0.8, tilt: 2, budget: 40_000 },
} as const satisfies Record<string, Form>;
export type FormName = keyof typeof FORMS;

/** The same words are always pressed by the same hand, so a screen looks the same when it comes back. */
export function handOf(text: string) {
  let h = 7;
  for (const char of text) h = (h * 31 + char.codePointAt(0)!) % 9973;
  return h;
}

/** Finished pieces, latest last: going back to a screen presses nothing again. */
const shelf = new Map<string, HTMLCanvasElement>();
const SHELF = 28;

function press(kiln: Kiln, name: FormName, dye: Dye, width: number, height: number, hand: number): HTMLCanvasElement {
  const key = [name, dye, width, height, hand, density()].join();
  const known = shelf.get(key);
  if (known) shelf.delete(key);
  const form: Form = FORMS[name];
  const make = () => {
    const [w, h] = [width + PAD * 2, height + PAD * 2];
    const unit = Math.min(density(), Math.sqrt(form.budget / (w * h)));
    const radius = Math.min(form.radius, height / 2 - 0.5, width / 2 - 0.5);
    const board = new Board(kiln, w, h, unit);
    board.press((g) => fill(g, slab(PAD, PAD, width, height, radius, PAD + radius * 0.6, form.uneven, hand)), {
      color: DYE[dye], seed: hand, edge: Math.min(form.edge, height * 0.42), skin: form.skin, lump: form.lump, spacing: form.spacing, tile: form.tile,
    });
    return board.canvas;
  };
  const piece = known ?? make();
  shelf.set(key, piece);
  if (shelf.size > SHELF) shelf.delete(shelf.keys().next().value!);
  return piece;
}

/** Wait after a change of size before the piece is pressed again; until then the old one is stretched. */
const SETTLE_MS = 120;

/**
 * Presses the clay under an element, in its exact size and with a hand of its own: no two pieces of
 * a screen share a dent. Without the kiln the flat colour of `.clay` stays.
 */
export const molded = (dye: Dye, form: FormName = 'button'): Attachment<HTMLElement> => (node) => {
  const kiln = kilnNow();
  if (!kiln) return;
  const hand = handOf(form === 'panel' ? form : node.textContent ?? '');
  const canvas = document.createElement('canvas');
  canvas.className = 'mold';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.rotate = `${(((hand % 21) - 10) / 10) * FORMS[form].tilt}deg`;
  node.prepend(canvas);
  node.dataset.molded = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shown = '';
  const lay = (width: number, height: number) => {
    if (width < 4 || height < 4 || shown === `${width}x${height}`) return;
    shown = `${width}x${height}`;
    const piece = press(kiln, form, dye, width, height, hand);
    canvas.width = piece.width;
    canvas.height = piece.height;
    canvas.getContext('2d')?.drawImage(piece, 0, 0);
  };
  const sizes = new ResizeObserver(([entry]) => {
    const box = entry?.borderBoxSize[0];
    if (!box) return;
    const [width, height] = [Math.round(box.inlineSize), Math.round(box.blockSize)];
    clearTimeout(timer);
    if (shown) timer = setTimeout(() => lay(width, height), SETTLE_MS);
    else lay(width, height);
  });
  sizes.observe(node);
  return () => {
    clearTimeout(timer);
    sizes.disconnect();
    canvas.remove();
    delete node.dataset.molded;
  };
};

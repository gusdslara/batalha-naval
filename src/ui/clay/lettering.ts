import type { Attachment } from 'svelte/attachments';
import { kilnNow } from '../../clay/loadKiln';
import type { Kiln } from '../../clay/kiln';
import { Board } from './board';
import { density } from './density';
import { DYE, type Dye } from './dye';

export interface LetterStyle {
  dye: Dye;
  /** Pressed into the piece below instead of laid on it. */
  stamped?: boolean;
  /** A darker letter underneath, where the ground changes colour. */
  backed?: boolean;
  /** Digits keep one width, so a clock does not jump. */
  tabular?: boolean;
}

/** Box of a letter in shares of the font size: base line from the top, height, room at the sides. */
const BASE = 1.12;
const TALL = 1.56;
const SIDE = 0.2;
/** Letters of the same kind are rolled this many times, so neighbours are never twins. */
const TWINS = 3;

interface Letter {
  canvas: HTMLCanvasElement;
  advance: number;
}
const tray = new Map<string, Letter>();
const TRAY = 700;
let ruler: CanvasRenderingContext2D | null = null;

function widthOf(char: string, size: number) {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = `700 ${size}px Fredoka`;
  return ruler.measureText(char).width;
}

function rolled(kiln: Kiln, char: string, twin: number, size: number, unit: number, { dye, stamped, backed, tabular }: LetterStyle): Letter {
  const key = [char, twin, size, unit, dye, stamped, backed].join();
  const known = tray.get(key);
  if (known) return known;
  const natural = widthOf(char, size);
  const advance = tabular && /\d/.test(char) ? widthOf('0', size) : natural;
  const board = new Board(kiln, advance + size * SIDE * 2, size * TALL, unit, size * SIDE + advance / 2, size * BASE);
  const seed = (char.codePointAt(0)! * 7 + twin * 131) % 9973;
  const lean = Math.sin(seed * 2.4) * (size > 24 ? 0.045 : 0.03);
  const drop = Math.cos(seed * 1.7) * size * 0.018;
  const draw = (fat: number, dx = 0, dy = 0) => (g: CanvasRenderingContext2D) => {
    g.translate(dx, drop + dy);
    g.rotate(lean);
    g.font = `700 ${size}px Fredoka`;
    g.textAlign = 'center';
    g.lineWidth = size * fat;
    g.fillText(char, 0, 0);
    if (fat > 0) g.strokeText(char, 0, 0);
  };
  const body = { seed, skin: size * 0.03, tile: size * 2.6, lump: size * 0.016, spacing: size * 0.34 };
  if (backed) board.press(draw(0.3), { ...body, color: 0x16203a, edge: size * 0.12, lift: size * 0.04 });
  if (stamped) {
    // The far wall of the dent catches the lamp.
    board.press(draw(0.05, size * 0.022, size * 0.034), { ...body, color: 0xffd989, edge: size * 0.05 });
    board.press(draw(0.02), { ...body, color: DYE[dye], edge: size * 0.1, swell: -0.8 });
  } else {
    board.press(draw(size < 18 ? 0.03 : 0.055), { ...body, color: DYE[dye], edge: size * 0.12, lift: backed ? 0 : size * 0.055 });
  }
  const letter = { canvas: board.canvas, advance };
  tray.set(key, letter);
  if (tray.size > TRAY) tray.delete(tray.keys().next().value!);
  return letter;
}

/** One word on a small board of its own, so lines still break where the browser wants them to. */
function wordCanvas(kiln: Kiln, word: string, size: number, spacing: number, unit: number, style: LetterStyle, first: number) {
  const letters = [...word].map((char, i) => rolled(kiln, char, (first + i) % TWINS, size, unit, style));
  const width = letters.reduce((sum, letter) => sum + letter.advance + spacing, 0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((width + size * SIDE * 2) * unit);
  canvas.height = Math.round(size * TALL * unit);
  const g = canvas.getContext('2d')!;
  let x = 0;
  for (const letter of letters) {
    g.drawImage(letter.canvas, Math.round(x * unit), 0);
    x += letter.advance + spacing;
  }
  // In em, so the word follows a media query that changes the font size.
  canvas.style.width = `${canvas.width / unit / size}em`;
  canvas.style.height = `${TALL}em`;
  return canvas;
}

/**
 * Lays the text of an element out in letters rolled from clay. The real text stays in the page for
 * screen readers, search and translation; without the kiln it is simply shown (theme.css, .letters).
 */
export const lettering = (text: string, style: LetterStyle): Attachment<HTMLElement> => (node) => {
  const kiln = kilnNow();
  if (!kiln || !text.trim()) return;
  const css = getComputedStyle(node);
  const size = Math.round(parseFloat(css.fontSize) * 4) / 4;
  const spacing = parseFloat(css.letterSpacing) || 0;
  const shown = css.textTransform === 'uppercase' ? text.toLocaleUpperCase() : text;
  const line = document.createElement('span');
  line.className = 'letters-line';
  line.setAttribute('aria-hidden', 'true');
  const unit = density();
  let first = 0;
  for (const word of shown.trim().split(/\s+/)) {
    if (first) line.append(' ');
    line.append(wordCanvas(kiln, word, size, spacing, unit, style, first));
    first += word.length;
  }
  node.append(line);
  node.dataset.set = '';
  return () => {
    line.remove();
    delete node.dataset.set;
  };
};

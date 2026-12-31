import type { Kiln } from '../../clay/kiln';
import { loadKiln } from '../../clay/loadKiln';
import { icons, packArt, type ArtName, type IconName } from '../icons.svelte';
import { Board, fill, lump, skinOverlay, slab, type PieceOptions } from './board';
import { density } from './density';
import { DYE } from './dye';
import { PAD } from './mold';
import { bakeTitle, TITLE_STACKED, TITLE_WIDE } from './title';

/**
 * Clay for the parts of the DOM that cannot carry a piece of their own (ui/clay/mold.ts presses the
 * panels and buttons one by one): baked once into CSS variables.
 * --clay-tex   see-through skin without prints (they would repeat), laid over any flat colour
 * --skin-*     nine-slice frames for border-image: hollows, fillings and the ring around the focus
 * --disc-*     whole round pieces
 * --cursor     the pointer
 */

/** Encodes off the main thread where the browser can; the blob stays alive for the whole session. */
const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('Could not encode a clay texture'))), 'image/webp', 0.92);
  });
/** Lets the browser paint between two bakes. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Width of the repeating slice; the skin and the lumps repeat with it. */
const REPEAT = 160;

interface Skin extends Omit<PieceOptions, 'seed' | 'tile' | 'period'> {
  radius: number;
  /** Corner size of the nine-slice, in CSS px. */
  corner: number;
  pad?: number;
  /** Size of the slice between the corners. */
  middle: readonly [number, number];
  /** Only a coil along the outline, this thick. */
  coil?: number;
}

const STRIP = { radius: 7, edge: 6, corner: 13, pad: 6, middle: [REPEAT, 2], skin: 1.6, lump: 0.7 } as const;
/** Room a tool pressed into the clay: the rim at the top left lies in the dark. */
const HOLLOW = { color: 0x1b2c55, swell: -0.62, skin: 1.5, lump: 0.8 } as const;

const SKINS: Record<string, Skin> = {
  hollow: { ...HOLLOW, radius: 18, edge: 8, corner: 34, middle: [REPEAT, 8] },
  'hollow-strip': { ...HOLLOW, radius: 9, edge: 5, corner: 13, pad: 3, middle: [REPEAT, 2] },
  'strip-good': { color: DYE.green, ...STRIP },
  'strip-warn': { color: DYE.brass, ...STRIP },
  'strip-bad': { color: DYE.red, ...STRIP },
  // Coils that a hand lays around a piece: focus, and plates that let the sea show through.
  ring: { color: DYE.cream, radius: 24, edge: 2.4, corner: 34, middle: [REPEAT, 8], coil: 4.4, skin: 0.8, lump: 0.5, lift: 1.4 },
  'ring-navy': { color: DYE.navy, radius: 20, edge: 2.6, corner: 34, middle: [REPEAT, 8], coil: 5, skin: 0.8, lump: 0.5, lift: 1.4 },
};

function bakeSkin(kiln: Kiln, { radius, corner, pad = PAD, middle, coil, ...piece }: Skin, seed: number, unit: number): HTMLCanvasElement {
  const [w, h] = [middle[0] + corner * 2, middle[1] + corner * 2];
  const board = new Board(kiln, w, h, unit);
  board.press((g) => {
    const outline = slab(pad, pad, w - pad * 2, h - pad * 2, radius, corner, pad < PAD ? 0.5 : 1.3);
    if (!coil) return fill(g, outline);
    g.lineWidth = coil;
    g.beginPath();
    outline.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  }, { spacing: 40, ...piece, seed, tile: REPEAT, period: [REPEAT, REPEAT] });
  return board.canvas;
}

/** Room for the uneven edge of a disc as a share of its diameter (see .clay-disc in theme.css). */
const DISC_PAD = 0.12;

const DISCS: Record<string, { color: number; size: number; kind?: 'hollow' | 'shot' | 'ring' }> = {
  brass: { color: DYE.brass, size: 68 },
  spent: { color: 0x6b6152, size: 68 },
  navy: { color: DYE.navy, size: 136 },
  hollow: { color: HOLLOW.color, size: 34, kind: 'hollow' },
  shot: { color: 0x34363f, size: 30, kind: 'shot' },
  ring: { color: DYE.cream, size: 68, kind: 'ring' },
  'ring-navy': { color: DYE.navy, size: 136, kind: 'ring' },
  'ring-brass': { color: DYE.brass, size: 68, kind: 'ring' },
};

function bakeDisc(kiln: Kiln, { color, size, kind }: (typeof DISCS)[string], seed: number, unit: number): HTMLCanvasElement {
  const r = size / 2;
  const half = r + size * DISC_PAD;
  const board = new Board(kiln, half * 2, half * 2, unit, half, half);
  const round = (radius: number) => (g: CanvasRenderingContext2D) => fill(g, lump(0, 0, radius, size * 0.011, seed));
  if (kind === 'ring') {
    const coil = Math.min(5, size * 0.065);
    return board.press((g) => {
      g.lineWidth = coil;
      g.beginPath();
      for (const [x, y] of lump(0, 0, r + size * 0.03, size * 0.012, seed)) g.lineTo(x, y);
      g.closePath();
      g.stroke();
    }, { color, seed, edge: coil * 0.5, skin: 0.8, lump: 0.5, lift: 1.4 }).canvas;
  }
  if (kind === 'hollow') return board.press(round(r - 0.5), { ...HOLLOW, seed, edge: r * 0.42, spacing: r * 0.8 }).canvas;
  if (kind === 'shot') return board.press(round(r - 0.5), { color, seed, edge: r * 0.9, skin: 1.4, lump: 0.8, spacing: r, lift: 2 }).canvas;
  board.press(round(r - 0.5), { color, seed, edge: r * 0.42, skin: 3.6, lump: 1.4, spacing: r * 0.7 });
  // The thumb that flattened the ball left its hollow.
  board.press((g) => fill(g, lump(0, 0, r * 0.74, size * 0.012, seed + 2)), { color, seed: seed + 1, edge: r * 0.3, swell: -0.32, skin: 4, lump: 0.8, spacing: r * 0.6 });
  return board.canvas;
}

/** A pointer cut from brass clay with a wooden tool. Its tip is at (4, 4). */
function bakePointer(kiln: Kiln, unit: number) {
  const board = new Board(kiln, 32, 32, unit);
  const arrow = [[4, 4], [24, 15], [15.5, 17.5], [20.5, 26], [16, 28], [11.5, 19.5], [5, 25]] as const;
  board.press((g) => {
    fill(g, arrow);
    g.lineWidth = 2.4;
    g.stroke();
  }, { color: 0x3a2417, seed: 81, edge: 2.4, skin: 0.6, lump: 0.4, lift: 1.2 });
  return board.press((g) => fill(g, arrow), { color: DYE.brass, seed: 82, edge: 3.2, skin: 0.8, lump: 0.4 }).canvas;
}

let ready: Promise<void> | null = null;
/** Settles when every skin and icon is in place; the match waits for it behind its loading screen. */
export const clayReady = () => ready ?? Promise.resolve();

/**
 * Bakes the skins into CSS variables. Resolves as soon as the menu ones are ready; the rest follows
 * in the background, one piece per task, while the player reads the menu.
 */
export async function installClaySkins(progress: (ratio: number) => void = () => {}) {
  const unit = density();
  const root = document.documentElement.style;
  root.setProperty('--dpr', String(unit));
  let kiln: Kiln;
  try {
    kiln = await loadKiln();
  } catch (error) {
    for (const name of Object.keys(packArt) as ArtName[]) icons[name] = packArt[name];
    throw error;
  }
  const install = async (name: string, bake: () => HTMLCanvasElement) => {
    root.setProperty(name, `url(${await toUrl(bake())})`);
  };
  const skin = (name: string) => install(`--skin-${name}`, () => bakeSkin(kiln, SKINS[name]!, 20 + Object.keys(SKINS).indexOf(name), unit));
  const disc = (name: string) => install(`--disc-${name}`, () => bakeDisc(kiln, DISCS[name]!, 40 + Object.keys(DISCS).indexOf(name), unit));

  // Everything the menu shows, one piece per task: it appears complete, never with blank buttons.
  const shown = [
    () => install('--clay-tex', () => skinOverlay(kiln, 256, Math.min(2, unit))),
    () => skin('ring'),
    () => skin('hollow'),
    () => cutArt('title', () => hangTitle(kiln, unit)),
    () => disc('brass'),
    () => layPointer(kiln, unit),
    ...MENU_ICONS.map((name) => () => cutIcon(kiln, name, unit)),
  ];
  const first = bakeAll(shown, progress);
  ready = first.catch(() => {}).then(() => bakeAll([
    ...ICON_NAMES.filter((name) => !MENU_ICONS.includes(name)).map((name) => () => cutIcon(kiln, name, unit)),
    ...Object.keys(DISCS).filter((name) => name !== 'brass').map((name) => () => disc(name)),
    ...Object.keys(SKINS).filter((name) => name !== 'ring' && name !== 'hollow').map((name) => () => skin(name)),
  ])).catch((error: unknown) => console.warn('Some clay skins could not be baked.', error));
  await first;
}

/** The pointer of the system would be the one thing on the table that is not clay. */
async function layPointer(kiln: Kiln, unit: number) {
  if (!matchMedia('(any-hover: hover)').matches) return;
  const sharp = Math.min(2, Math.max(1, Math.round(unit)));
  const url = await toUrl(bakePointer(kiln, sharp));
  document.documentElement.style.setProperty('--cursor', `image-set(url(${url}) ${sharp}x) 4 4, auto`);
}

/** Bakes one piece per task, so the page keeps painting; encoding runs on the side. */
async function bakeAll(pieces: ReadonlyArray<() => Promise<void>>, progress: (ratio: number) => void = () => {}) {
  const encoding: Promise<void>[] = [];
  let done = 0;
  for (const bake of pieces) {
    await breathe();
    encoding.push(bake().then(() => progress(++done / pieces.length)));
  }
  await Promise.all(encoding);
}

/** Icons of the controls guide, on screen from the first frame. */
const MENU_ICONS: readonly IconName[] = ['iconTurnLeft', 'iconForward', 'iconTurnRight', 'iconFireLeft', 'iconFireFront', 'iconFireRight'];
const ICON_NAMES = (Object.keys(packArt) as ArtName[]).filter((name): name is IconName => name !== 'title');

async function cutArt(name: ArtName, bake: () => Promise<void>) {
  try {
    await bake();
  } catch (error) {
    console.warn(`Clay art unavailable for ${name}, keeping the original.`, error);
    icons[name] = packArt[name];
  }
}

const cutIcon = (kiln: Kiln, name: IconName, unit: number) => cutArt(name, () => bakeIcon(kiln, name, 200 + ICON_NAMES.indexOf(name), unit));

/* ------------------------------------------------------------------ icons and title */

/** A tall sign where there is height for it, a low one on low screens. Follows the window. */
async function hangTitle(kiln: Kiln, unit: number) {
  await document.fonts.load('700 60px Fredoka', 'ARRR!');
  const low = matchMedia('(max-height: 700px)');
  const signs = new Map<boolean, string>();
  const hang = async () => {
    const layout = low.matches ? TITLE_WIDE : TITLE_STACKED;
    const wide = low.matches;
    let url = signs.get(wide);
    if (!url) signs.set(wide, (url = await toUrl(bakeTitle(kiln, layout, unit))));
    if (low.matches !== wide) return; // turned while this one was being encoded
    document.documentElement.style.setProperty('--title-ratio', `${layout.width} / ${layout.height}`);
    icons.title = url;
  };
  low.addEventListener('change', () => void hang().catch((error: unknown) => console.warn('The title could not be modelled again.', error)));
  await hang();
}

const ICON_SIZE = 34;
const BARK = 0x4a2a18;
const SHOT = 0x34363f;
/** Icons are small: a fat edge and shallow prints. */
const SMALL_PIECE = { edge: 3, skin: 0.8, lump: 0.4, spacing: 9, tile: 90, lift: 1.4 } as const;

type Stamp = (board: Board) => void;
const ball = (board: Board, x: number, y: number, r: number, color: number, seed: number) =>
  board.press((g) => fill(g, lump(x, y, r, r * 0.03, seed)), { ...SMALL_PIECE, edge: r * 0.85, color, seed });
const coil = (board: Board, from: readonly [number, number], to: readonly [number, number], thick: number, color: number, seed: number) =>
  board.press((g) => {
    g.lineWidth = thick;
    g.beginPath();
    g.moveTo(...from);
    g.lineTo(...to);
    g.stroke();
  }, { ...SMALL_PIECE, edge: thick * 0.45, color, seed, lift: 0.8 });

/** Icons whose painted detail would not survive as one silhouette are modelled from scratch (centre at 0, 0). */
const MODELLED: Partial<Record<IconName, Stamp>> = {
  iconPause: (board) => {
    for (const s of [-1, 1]) coil(board, [s * 5.6, -7], [s * 5.6, 7], 7, BARK, 210 + s);
  },
  iconTime: (board) => {
    ball(board, 0, 0, 13.5, 0x8a5a34, 213);
    board.press((g) => fill(g, lump(0, 0, 9.8, 0.3, 3)), { ...SMALL_PIECE, edge: 2, lift: 0, color: 0xfaf0d8, seed: 214 });
    coil(board, [0, 0], [0, -5.6], 2.6, BARK, 215);
    coil(board, [0, 0], [4.4, 2.4], 2.6, BARK, 216);
  },
  iconFireFront: (board) => shot(board, 0, -5.5, 7.2, 0),
  // Only the middle ball flies ahead: three in a row would read as a list.
  iconFireLeft: (board) => ([[-3.5, -9.4], [-9, 0], [-3.5, 9.4]] as const).forEach(([x, y]) => shot(board, x, y, 4.7, 1)),
  iconFireRight: (board) => ([[3.5, -9.4], [9, 0], [3.5, 9.4]] as const).forEach(([x, y]) => shot(board, x, y, 4.7, -1)),
  cardTwinBow: (board) => {
    for (const s of [-1, 1]) {
      coil(board, [s * 6.4, 4.4], [s * 6.4, 11], 3, GOLD, 240 + s);
      ball(board, s * 6.4, -4, 5.8, IRON, 243 + s);
    }
  },
  cardFullBattery: (board) => {
    coil(board, [0, -9], [0, 9], 9, TIMBER, 250);
    for (const s of [-1, 1]) for (const y of [-9, 0, 9]) ball(board, s * 10.6, y, 3.8, IRON, 251 + s + y);
  },
  cardRam: (board) => {
    coil(board, [0, 6], [0, 12], 6, TIMBER, 256);
    board.press((g) => fill(g, [[0, -14], [9.5, 8], [0, 4], [-9.5, 8]]), { ...SMALL_PIECE, edge: 4, color: IRON, seed: 257 });
  },
  cardTrailBarrel: (board) => {
    coil(board, [0, -4.5], [0, 4.5], 18, TIMBER, 260);
    for (const y of [-6, 6]) coil(board, [-7.6, y], [7.6, y], 3, IRON, 262 + y);
  },
};
const IRON = 0xb6bdc9;
const GOLD = 0xf5b92f;
const TIMBER = 0xb8733f;

/** Cannonball with rolled streaks behind it: `dir` 0 flies up, 1 flies left, -1 flies right. */
function shot(board: Board, x: number, y: number, r: number, dir: -1 | 0 | 1) {
  const streak = 0x7a4215;
  if (dir) coil(board, [x + dir * (r + 3.4), y], [x + dir * (r + 8.6), y], 2.7, streak, 230 + y);
  else for (const s of [-1, 0, 1]) coil(board, [x + s * 5, y + r + (s ? 2.4 : 4.4)], [x + s * 5.6, y + r + (s ? 7.4 : 10)], 2.7, streak, 233 + s);
  ball(board, x, y, r, SHOT, 220 + y);
}

const ICON_DYE: Partial<Record<IconName, number>> = {
  iconHeart: 0xde4335, iconScore: GOLD, iconDash: BARK, iconCheck: 0x9bd765, fxRapid: GOLD, fxShield: IRON,
  cardHotShot: 0xf2792b, cardHull: IRON, cardMagnet: 0xe04a3c, cardCarpenter: 0xe0a35c, cardPatchUp: 0xf3c9a0, cardBounty: GOLD,
};
/** The cards show their picture larger than the plates do. */
const CARD_SHARPNESS = 1.5;

async function bakeIcon(kiln: Kiln, name: IconName, seed: number, unit: number) {
  const half = ICON_SIZE / 2;
  const board = new Board(kiln, ICON_SIZE, ICON_SIZE, name.startsWith('card') ? unit * CARD_SHARPNESS : unit, half, half);
  const model = MODELLED[name];
  if (model) {
    model(board);
  } else {
    const image = new Image();
    image.src = packArt[name];
    await image.decode();
    // The pack art is only a cutter: its silhouette is pressed out of clay, the painted shading is dropped.
    board.press((g) => g.drawImage(image, 2 - half, 1 - half, ICON_SIZE - 4, ICON_SIZE - 4), { ...SMALL_PIECE, edge: 4.2, color: ICON_DYE[name] ?? 0xfaf0d8, seed });
  }
  icons[name] = await toUrl(board.canvas);
}

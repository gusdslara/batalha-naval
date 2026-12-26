import type { Kiln } from '../../clay/kiln';
import { loadKiln } from '../../clay/loadKiln';
import { uiScale } from '../../game/config/controlLayout';
import { TOUCH_QUERY } from '../../game/config/readViewport';
import { icons, packArt, type ArtName, type IconName } from '../icons.svelte';
import { Board, fill, lump, skinOverlay, slab } from './board';
import { bakeTitle, TITLE_STACKED, TITLE_WIDE } from './title';

/**
 * Clay for the DOM: baked once by the same kiln as the props of the game, into CSS variables.
 * --clay-tex   see-through skin with prints, laid over any flat colour
 * --skin-*     nine-slice slabs for border-image
 * --disc-*     whole round buttons
 */
const density = () => Math.max(1, Math.min(3, (window.devicePixelRatio || 1) * uiScale(innerWidth, innerHeight, matchMedia(TOUCH_QUERY).matches)));

/** Encodes off the main thread where the browser can; the blob stays alive for the whole session. */
const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('Could not encode a clay texture'))), 'image/webp', 0.92);
  });
/** Lets the browser paint between two bakes. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Mirrors the tokens in theme.css. */
const DYE = { navy: 0x2b4a86, deep: 0x1d2f58, wood: 0x84512f, brass: 0xe9a930, red: 0xb93a2f, green: 0x6fb040 } as const;

/** Room around a piece for its uneven edge, in CSS px. theme.css mirrors it as --lip-out. */
const PAD = 14;
/** Width of the repeating slice; the skin and the lumps repeat with it. */
const REPEAT = 160;

interface Skin {
  color: number;
  radius: number;
  /** Radius of the rounded edge. */
  edge: number;
  /** Corner size of the nine-slice, in CSS px. */
  corner: number;
  pad?: number;
  /** Size of the slice between the corners. */
  middle?: readonly [number, number];
  skin?: number;
  lump?: number;
}

const BUTTON = { radius: 20, edge: 13, corner: 34, middle: [REPEAT, 14], skin: 3.4, lump: 1.3 } as const;
const PLATE = { radius: 20, edge: 10, corner: 34, middle: [REPEAT, 8], skin: 2.4, lump: 1 } as const;
const STRIP = { radius: 7, edge: 6, corner: 13, pad: 6, middle: [REPEAT, 2], skin: 1.6, lump: 0.7 } as const;

const SKINS: Record<string, Skin> = {
  panel: { color: DYE.navy, radius: 26, edge: 13, corner: 44, middle: [REPEAT, REPEAT], skin: 2.9, lump: 1.9 },
  brass: { color: DYE.brass, ...BUTTON },
  wood: { color: DYE.wood, ...BUTTON },
  deep: { color: DYE.deep, ...PLATE },
  navy: { color: DYE.navy, ...PLATE },
  red: { color: DYE.red, ...PLATE },
  'strip-good': { color: DYE.green, ...STRIP },
  'strip-warn': { color: DYE.brass, ...STRIP },
  'strip-bad': { color: DYE.red, ...STRIP },
};

const DISCS: Record<string, { color: number; size: number }> = {
  brass: { color: DYE.brass, size: 68 },
  navy: { color: DYE.navy, size: 136 },
};

function bakeSkin(kiln: Kiln, skin: Skin, seed: number, unit: number): HTMLCanvasElement {
  const pad = skin.pad ?? PAD;
  const [w, h] = (skin.middle ?? [REPEAT, REPEAT]).map((m) => m + skin.corner * 2) as [number, number];
  const board = new Board(kiln, w, h, unit);
  board.press((g) => fill(g, slab(pad, pad, w - pad * 2, h - pad * 2, skin.radius, skin.corner, skin.pad ? 0.5 : 1.3)), {
    color: skin.color, seed, edge: skin.edge, skin: skin.skin, lump: skin.lump, spacing: 40, tile: REPEAT, period: [REPEAT, REPEAT],
  });
  return board.canvas;
}

/** Room for the uneven edge of a disc as a share of its diameter (see .clay-disc in theme.css). */
const DISC_PAD = 0.12;

function bakeDisc(kiln: Kiln, disc: (typeof DISCS)[string], seed: number, unit: number): HTMLCanvasElement {
  const r = disc.size / 2;
  const half = r + disc.size * DISC_PAD;
  const board = new Board(kiln, half * 2, half * 2, unit, half, half);
  board.press((g) => fill(g, lump(0, 0, r - 0.5, disc.size * 0.011, seed)), { color: disc.color, seed, edge: r * 0.42, skin: 3.6, lump: 1.4, spacing: r * 0.7 });
  // The thumb that flattened the ball left its hollow.
  board.press((g) => fill(g, lump(0, 0, r * 0.74, disc.size * 0.012, seed + 2)), { color: disc.color, seed: seed + 1, edge: r * 0.3, swell: -0.32, skin: 4, lump: 0.8, spacing: r * 0.6 });
  return board.canvas;
}

let ready: Promise<void> | null = null;
/** Settles when every skin and icon is in place; the match waits for it behind its loading screen. */
export const clayReady = () => ready ?? Promise.resolve();

/**
 * Bakes the skins into CSS variables. Resolves as soon as the menu ones are ready; the rest follows
 * in the background, one piece per task, while the player reads the menu.
 */
export async function installClaySkins() {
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
    () => skin('panel'),
    () => skin('brass'),
    () => skin('wood'),
    () => skin('deep'),
    () => cutArt('title', () => hangTitle(kiln, unit)),
    () => disc('brass'),
    ...MENU_ICONS.map((name) => () => cutIcon(kiln, name, unit)),
  ];
  const first = bakeAll(shown);
  ready = first.catch(() => {}).then(() => bakeAll([
    ...ICON_NAMES.filter((name) => !MENU_ICONS.includes(name)).map((name) => () => cutIcon(kiln, name, unit)),
    () => disc('navy'),
    ...['navy', 'strip-good', 'strip-warn', 'strip-bad', 'red'].map((name) => () => skin(name)),
  ])).catch((error: unknown) => console.warn('Some clay skins could not be baked.', error));
  await first;
}

/** Bakes one piece per task, so the page keeps painting; encoding runs on the side. */
async function bakeAll(pieces: ReadonlyArray<() => Promise<void>>) {
  const encoding: Promise<void>[] = [];
  for (const bake of pieces) {
    await breathe();
    encoding.push(bake());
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

/** Two rows of big letters where there is height for them, one row on low screens. Follows the window. */
async function hangTitle(kiln: Kiln, unit: number) {
  await document.fonts.load('700 60px Fredoka', 'PIRATE BATTLE');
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
};

/** Cannonball with rolled streaks behind it: `dir` 0 flies up, 1 flies left, -1 flies right. */
function shot(board: Board, x: number, y: number, r: number, dir: -1 | 0 | 1) {
  const streak = 0x7a4215;
  if (dir) coil(board, [x + dir * (r + 3.4), y], [x + dir * (r + 8.6), y], 2.7, streak, 230 + y);
  else for (const s of [-1, 0, 1]) coil(board, [x + s * 5, y + r + (s ? 2.4 : 4.4)], [x + s * 5.6, y + r + (s ? 7.4 : 10)], 2.7, streak, 233 + s);
  ball(board, x, y, r, SHOT, 220 + y);
}

const ICON_DYE: Partial<Record<IconName, number>> = { iconHeart: 0xde4335, iconScore: 0xf5b92f };

async function bakeIcon(kiln: Kiln, name: IconName, seed: number, unit: number) {
  const half = ICON_SIZE / 2;
  const board = new Board(kiln, ICON_SIZE, ICON_SIZE, unit, half, half);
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

import { uiScale } from '../../game/config/controlLayout';
import { TOUCH_QUERY } from '../../game/config/readViewport';
import { icons, packArt, type ArtName, type IconName } from '../icons.svelte';
import { Collage } from './collage';
import { FIBRE_TILE, fibreOverlay } from './fibres';
import { circle, handCut, resample, roundRect, type Pt, type Sampled } from './shapes';
import { bakeTitle, TITLE_STACKED, TITLE_WIDE } from './title';

/**
 * Felt for the DOM: the same wool as the game, baked once into CSS variables.
 * --felt-tex   transparent fibre tile, laid over any swatch colour
 * --skin-*     nine-slice cut edges (fringe, sheet thickness, stitches) for border-image
 * --disc-*     whole round buttons
 */
const density = () => Math.max(1, Math.min(3, (window.devicePixelRatio || 1) * uiScale(innerWidth, innerHeight, matchMedia(TOUCH_QUERY).matches)));

/** Encodes off the main thread where the browser can; the blob stays alive for the whole session. */
const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('Could not encode a felt texture'))), 'image/webp', 0.9);
  });
/** Lets the browser paint between two bakes. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

const DYE = { navy: 0x2b3f6b, deep: 0x1e2c4e, wood: 0x7d5232, brass: 0xe0a53a, red: 0xc0453a, green: 0x6aa84f } as const;
const CREAM = 0xf0e2c2;

/** Room around the cut for loose fibres and the sheet edge, in CSS px. theme.css mirrors it as --fringe-out. */
const PAD = 14;

interface Skin {
  color: number;
  radius: number;
  stitch: number;
  kind: 'running' | 'blanket' | 'none';
  /** Corner size of the nine-slice, in CSS px. */
  corner: number;
  pad?: number;
  fuzz?: number;
  /** Stitches per repeating edge slice: few for small HUD plates, more on wide buttons. */
  cells?: number;
}

const SKINS: Record<string, Skin> = {
  panel: { color: DYE.navy, radius: 24, stitch: CREAM, kind: 'blanket', corner: 44 },
  brass: { color: DYE.brass, radius: 18, stitch: 0x8a5316, kind: 'running', corner: 34 },
  wood: { color: DYE.wood, radius: 18, stitch: CREAM, kind: 'running', corner: 34 },
  deep: { color: DYE.deep, radius: 18, stitch: CREAM, kind: 'running', corner: 34 },
  navy: { color: DYE.navy, radius: 18, stitch: CREAM, kind: 'running', corner: 34, cells: 3 },
  red: { color: DYE.red, radius: 18, stitch: CREAM, kind: 'running', corner: 34, cells: 3 },
  'strip-good': { color: DYE.green, radius: 6, stitch: 0, kind: 'none', corner: 13, pad: 6, fuzz: 0.4, cells: 3 },
  'strip-warn': { color: DYE.brass, radius: 6, stitch: 0, kind: 'none', corner: 13, pad: 6, fuzz: 0.4, cells: 3 },
  'strip-bad': { color: DYE.red, radius: 6, stitch: 0, kind: 'none', corner: 13, pad: 6, fuzz: 0.4, cells: 3 },
};

const DISCS: Record<string, { color: number; stitch: number; size: number }> = {
  brass: { color: DYE.brass, stitch: 0x8a5316, size: 68 },
  navy: { color: DYE.navy, stitch: CREAM, size: 136 },
};

/**
 * Stitch positions around a nine-slice so every edge slice holds whole stitches: the pattern then
 * repeats without a cut thread. Clockwise from the top edge, in device pixels.
 */
function sliceStitches(size: number, corner: number, inset: number, radius: number, period: number, unit: number): Sampled[] {
  const cells = Math.round((size - corner * 2) / period);
  const out: Sampled[] = [];
  const turn = (line: Pt[], steps: number) => {
    // Walk the corner between the two slice borders, half a period away from each.
    const fine = resample(line, 0.25, false);
    for (let i = 0; i < steps; i++) out.push(fine[Math.min(fine.length - 1, Math.round(((i + 0.5) / steps) * (fine.length - 1)))]!);
  };
  const r = Math.max(2, radius - inset);
  const near = inset + r;
  for (let side = 0; side < 4; side++) {
    const start = out.length;
    for (let i = 0; i < cells; i++) out.push({ x: corner + (i + 0.5) * period, y: inset, tx: 1, ty: 0 });
    const line: Pt[] = [[size - corner, inset]];
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * (Math.PI / 2);
      line.push([size - near + Math.cos(a) * r, near + Math.sin(a) * r]);
    }
    line.push([size - inset, corner]);
    const length = (corner - near) * 2 + (r * Math.PI) / 2;
    turn(line, Math.max(1, Math.round(length / period)));
    // Rotate this side into place around the centre.
    for (let i = start; i < out.length; i++) {
      let p = out[i]!;
      for (let q = 0; q < side; q++) p = { x: size - p.y, y: p.x, tx: -p.ty, ty: p.tx };
      out[i] = p;
    }
  }
  return out.map((p) => ({ ...p, x: p.x * unit, y: p.y * unit }));
}

function bakeSkin(skin: Skin, seed: number, unit: number): HTMLCanvasElement {
  const pad = skin.pad ?? PAD;
  const period = skin.kind === 'blanket' ? 15 : 13;
  const size = skin.corner * 2 + period * (skin.cells ?? 7);
  const c = new Collage(size, size, unit);
  const k = Math.min(1.4, 0.7 + unit * 0.3);
  // Edge slices repeat, so every fibre is short: a stray hair would come back at regular intervals.
  const fuzz = (skin.fuzz ?? 0.62) * k;
  c.piece(roundRect(pad, pad, size - pad * 2, size - pad * 2, skin.radius), { color: skin.color, seed, thick: skin.kind === 'none' ? 0 : 2.4 * unit, fuzz, nap: 0.7, strays: 0 });
  const yarn = { color: skin.stitch, seed };
  if (skin.kind === 'running') c.sewAt(sliceStitches(size, skin.corner, pad + 6, skin.radius + pad, period, unit), { ...yarn, width: 1.9 * unit, dash: 7.4 * unit });
  if (skin.kind === 'blanket') c.blanketAt(sliceStitches(size, skin.corner, pad + 1, skin.radius + pad, period, unit), 1, { ...yarn, width: 2.1 * unit, tooth: 8 * unit, rail: roundRect(pad + 1, pad + 1, size - pad * 2 - 2, size - pad * 2 - 2, skin.radius - 1) });
  return c.canvas;
}

/** Fringe room of a disc as a share of its diameter (see --disc-out in theme.css). */
const DISC_PAD = 0.12;

function bakeDisc(disc: (typeof DISCS)[string], seed: number, unit: number): HTMLCanvasElement {
  const pad = disc.size * DISC_PAD;
  const half = disc.size / 2 + pad;
  const c = new Collage(half * 2, half * 2, unit, half, half);
  const k = Math.min(1.4, 0.7 + unit * 0.3);
  c.piece(handCut(circle(0, 0, disc.size / 2 - 0.5, 90), 0.5, 40, seed), { color: disc.color, seed, thick: 2.6 * unit, fuzz: 0.62 * k, strays: 0.01 });
  c.sew(circle(0, 0, disc.size / 2 - 6.5, 72), { color: disc.stitch, seed, width: 1.9 * unit, dash: 6.6 * unit, gap: 5 * unit });
  return c.canvas;
}

let ready: Promise<void> | null = null;
/** Settles when every skin and icon is in place; the match waits for it behind its loading screen. */
export const feltReady = () => ready ?? Promise.resolve();

/**
 * Bakes the skins into CSS variables. Resolves as soon as the menu ones are ready; the rest follows
 * in the background, one piece per task, while the player reads the menu.
 */
export async function installFeltSkins() {
  const unit = density();
  const root = document.documentElement.style;
  root.setProperty('--felt-tile-size', `${FIBRE_TILE / unit}px`);
  root.setProperty('--dpr', String(unit));
  const install = async (name: string, bake: () => HTMLCanvasElement) => {
    root.setProperty(name, `url(${await toUrl(bake())})`);
  };
  const skin = (name: string) => install(`--skin-${name}`, () => bakeSkin(SKINS[name]!, 20 + Object.keys(SKINS).indexOf(name), unit));
  const disc = (name: string) => install(`--disc-${name}`, () => bakeDisc(DISCS[name]!, 40 + Object.keys(DISCS).indexOf(name), unit));

  // Everything the menu shows, one piece per task: it appears complete, never with blank buttons.
  const shown = [
    () => install('--felt-tex', fibreOverlay),
    () => skin('panel'),
    () => skin('brass'),
    () => skin('wood'),
    () => skin('deep'),
    () => cutArt('title', () => hangTitle(unit)),
    () => disc('brass'),
    ...MENU_ICONS.map((name) => () => cutIcon(name, unit)),
  ];
  const first = bakeAll(shown);
  ready = first.catch(() => {}).then(() => bakeAll([
    ...ICON_NAMES.filter((name) => !MENU_ICONS.includes(name)).map((name) => () => cutIcon(name, unit)),
    () => disc('navy'),
    ...['navy', 'strip-good', 'strip-warn', 'strip-bad', 'red'].map((name) => () => skin(name)),
  ])).catch((error: unknown) => console.warn('Some felt skins could not be baked.', error));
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
    console.warn(`Felt art unavailable for ${name}, keeping the original.`, error);
    icons[name] = packArt[name];
  }
}

const cutIcon = (name: IconName, unit: number) => cutArt(name, () => bakeIcon(name, 200 + ICON_NAMES.indexOf(name), unit));

/* ------------------------------------------------------------------ icons and title */

/** Two rows of big letters where there is height for them, one row on low screens. Follows the window. */
async function hangTitle(unit: number) {
  await document.fonts.load('700 60px Fredoka', 'PIRATE BATTLE');
  const low = matchMedia('(max-height: 700px)');
  const signs = new Map<boolean, string>();
  const hang = async () => {
    const layout = low.matches ? TITLE_WIDE : TITLE_STACKED;
    const wide = low.matches;
    let url = signs.get(wide);
    if (!url) signs.set(wide, (url = await toUrl(bakeTitle(layout, unit))));
    if (low.matches !== wide) return; // turned while this one was being encoded
    document.documentElement.style.setProperty('--title-ratio', `${layout.width} / ${layout.height}`);
    icons.title = url;
  };
  low.addEventListener('change', () => void hang().catch((error: unknown) => console.warn('The title could not be cut again.', error)));
  await hang();
}

const ICON_SIZE = 34;
const BARK = 0x4a2a18;
const SHOT = 0x34363f;

/** Icons whose painted detail would not survive as one silhouette are cut from scratch (centre at 0, 0). */
const CUT_ICONS: Partial<Record<IconName, (c: Collage, unit: number) => void>> = {
  iconPause: (c, unit) => {
    for (const s of [-1, 1]) c.piece(roundRect(s * 6 - 3.6, -10, 7.2, 20, 2.6), { color: BARK, seed: 210 + s, lift: 1.2 * unit, thick: unit, fuzz: 0.35 });
  },
  iconTime: (c, unit) => {
    c.piece(handCut(circle(0, 0, 13.5, 60), 0.3, 20, 3), { color: 0x8a5a34, seed: 213, lift: 1.4 * unit, thick: unit, fuzz: 0.4 });
    c.piece(circle(0, 0, 10, 48), { color: 0xf3e7cb, seed: 214, fuzz: 0.25 });
    c.sew([[0, 0], [0, -6.5]], { color: BARK, width: 2.2 * unit, dash: 5 * unit, gap: 3 * unit, closed: false });
    c.sew([[0, 0], [5, 2.6]], { color: BARK, width: 2.2 * unit, dash: 5 * unit, gap: 3 * unit, closed: false });
  },
  iconFireFront: (c, unit) => shot(c, unit, 0, -5.5, 7.2, 0),
  // Only the middle ball flies ahead: three in a row would read as a list.
  iconFireLeft: (c, unit) => ([[-3.5, -9.4], [-9, 0], [-3.5, 9.4]] as const).forEach(([x, y]) => shot(c, unit, x, y, 4.7, 1)),
  iconFireRight: (c, unit) => ([[3.5, -9.4], [9, 0], [3.5, 9.4]] as const).forEach(([x, y]) => shot(c, unit, x, y, 4.7, -1)),
};

/** Wool cannonball with a thread streak behind it: `dir` 0 flies up, 1 flies left, -1 flies right. */
function shot(c: Collage, unit: number, x: number, y: number, r: number, dir: -1 | 0 | 1) {
  const streak = { color: 0x7a4215, width: 2.3 * unit, dash: 4.6 * unit, gap: 2.2 * unit, closed: false };
  if (dir) c.sew([[x + dir * (r + 2.6), y], [x + dir * (r + 9.4), y]], streak);
  else for (const s of [-1, 0, 1]) c.sew([[x + s * 5, y + r + (s ? 1.6 : 3.6)], [x + s * 5.6, y + r + (s ? 8.4 : 11)]], streak);
  c.piece(circle(x, y, r, 40), { color: SHOT, seed: 220 + y, lift: 1.2 * unit, thick: 0.9 * unit, fuzz: 0.3, strays: 0 });
}

const ICON_DYE: Partial<Record<IconName, number>> = { iconHeart: 0xd24a40, iconScore: 0xeab23f };

async function bakeIcon(name: IconName, seed: number, unit: number) {
  const half = ICON_SIZE / 2;
  const c = new Collage(ICON_SIZE, ICON_SIZE, unit, half, half);
  const cut = CUT_ICONS[name];
  if (cut) {
    cut(c, unit);
  } else {
    const image = new Image();
    image.src = packArt[name];
    await image.decode();
    // The pack art is only a stencil: its silhouette is cut from felt, the painted shading is dropped.
    c.stencil(-half, -half, ICON_SIZE, ICON_SIZE, (g) => g.drawImage(image, 1 - half, -half, ICON_SIZE - 2, ICON_SIZE - 2), { color: ICON_DYE[name] ?? CREAM, seed, lift: 1.2 * unit, thick: unit, fuzz: 0.35 });
  }
  icons[name] = await toUrl(c.canvas);
}

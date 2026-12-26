import type { IslandConfig, PropConfig } from './gameplay';
import { layoutControls, type ControlLayout, type Rect, type ViewportInfo } from './controlLayout';
import { generateWorld } from './worldgen';

/** Every arena has the same area, so enemy density and scores stay comparable between screens. */
export const ARENA_AREA = 1280 * 720;
export const ASPECT_MIN = 1 / 3.6;
export const ASPECT_MAX = 3.6;
/** Free water on each side of the player's first run north, measured from the hull (radius 22). */
export const LANE_CLEARANCE = 30;

export interface ArenaPlan {
  width: number;
  height: number;
  margin: number;
  islands: IslandConfig[];
  /** Barrels and chests afloat when the match starts. */
  props?: PropConfig[];
  playerSpawn: { x: number; y: number; heading: number };
}

/**
 * The sea of a real match: made from the seed alone, the same on every screen (see worldgen.ts).
 * planArena below stays for the small sea behind the menu, which is the shape of the screen.
 */
export const planWorld = (seed: number): ArenaPlan => generateWorld(seed);

/** Every screen shows the same amount of sea, in its own shape. */
export const VIEW_AREA = ARENA_AREA;
/** Between 9:21 and 21:9 the view is exactly VIEW_AREA; a longer screen keeps its short side and sees more along the other. */
export const VIEW_ASPECT_MIN = 9 / 21;
export const VIEW_ASPECT_MAX = 21 / 9;
/** Farthest visible point from the middle of any allowed view, in units: enemies appear beyond it (spawn.ring). */
export const VIEW_REACH = Math.hypot(Math.sqrt(VIEW_AREA * VIEW_ASPECT_MAX), Math.sqrt(VIEW_AREA / VIEW_ASPECT_MAX)) / 2;

export interface ViewPlan {
  /** World units on screen. */
  width: number;
  height: number;
  /** CSS pixels per world unit. */
  scale: number;
}

/** How much of the sea a screen shows: the same area for everybody, wide or tall as the screen is. */
export function planView(screen: { width: number; height: number }): ViewPlan {
  const aspect = clamp(screen.width / screen.height, VIEW_ASPECT_MIN, VIEW_ASPECT_MAX);
  const width = Math.sqrt(VIEW_AREA * aspect);
  const scale = Math.min(screen.width / width, screen.height / (VIEW_AREA / width));
  return { width: screen.width / scale, height: screen.height / scale, scale };
}

/** The views that enemies must not appear in: the usual screen shapes between the two limits. */
export const FAIR_VIEWS: ReadonlyArray<{ width: number; height: number }> = [9 / 21, 9 / 19.5, 9 / 16, 3 / 4, 1, 4 / 3, 16 / 9, 19.5 / 9, 21 / 9].map((aspect) => {
  const width = Math.sqrt(VIEW_AREA * aspect);
  return { width, height: VIEW_AREA / width };
});

/** How the camera frames the ship: a little ahead of the bow, and never far past the limit of the sea. */
export const CAMERA = {
  /** The view runs ahead by this many seconds of sailing, up to leadMax units. */
  leadSec: 0.4,
  leadMax: 72,
  /** Sea beyond the limit that may show, so a ship at the rope is not pressed against the edge of the screen. */
  peek: 96,
} as const;

/**
 * Where the middle of the view belongs for a ship (the renderer eases towards it and shakes around it).
 * A sea smaller than the view, like the one behind the menu, is simply centred.
 */
export function frameCamera(arena: { width: number; height: number }, view: { width: number; height: number }, ship: { x: number; y: number; heading: number; speed: number }) {
  const lead = Math.min(CAMERA.leadMax, Math.max(0, ship.speed) * CAMERA.leadSec);
  const along = (at: number, size: number, shown: number) => (shown >= size + CAMERA.peek * 2 ? size / 2 : clamp(at, shown / 2 - CAMERA.peek, size - shown / 2 + CAMERA.peek));
  return {
    x: along(ship.x + Math.cos(ship.heading) * lead, arena.width, view.width),
    y: along(ship.y + Math.sin(ship.heading) * lead, arena.height, view.height),
  };
}

/**
 * True when a point of the sea, with `margin` around it, shows on any of the usual screens that follow
 * this ship. Near the limit the camera is held back and shows more on the open side: this knows it.
 */
export function inAnyFairView(arena: { width: number; height: number }, ship: { x: number; y: number; heading: number; speed: number }, x: number, y: number, margin: number): boolean {
  for (const view of FAIR_VIEWS) {
    const centre = frameCamera(arena, view, ship);
    if (Math.abs(x - centre.x) < view.width / 2 + margin && Math.abs(y - centre.y) < view.height / 2 + margin) return true;
  }
  return false;
}

/**
 * True when a point, with `margin` to spare, shows on every usual screen that follows this ship: the
 * square that an upright phone and a lying one have in common. Guns that are aimed only open fire
 * from inside it, so nobody is shot at by something their screen does not show.
 */
export function inEveryFairView(arena: { width: number; height: number }, ship: { x: number; y: number; heading: number; speed: number }, x: number, y: number, margin: number): boolean {
  for (const view of FAIR_VIEWS) {
    const centre = frameCamera(arena, view, ship);
    if (Math.abs(x - centre.x) > view.width / 2 - margin || Math.abs(y - centre.y) > view.height / 2 - margin) return false;
  }
  return true;
}

/** A sea that no screen shows whole: the camera follows the ship. The arenas of planArena are the screen itself. */
export const isOpenSea = (arena: { width: number; height: number }) => arena.width * arena.height > VIEW_AREA * 1.5;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Islands stay this far from the arena edge, so ships can always sail around them. */
const EDGE = 84;
/** Half of the lane: hull radius, the required clearance and a little spare for rounding. */
const LANE = 22 + LANE_CLEARANCE + 4;

interface Size { w: number; h: number; r: number }

/**
 * Plans one match for one screen: the arena takes the aspect ratio of the whole screen, notch included,
 * so ships sail up to every edge. The islands keep out of the HUD, the thumbs and the player's way.
 * 1280x720 without touch is the classic layout.
 */
export function planArena(view: ViewportInfo, controls: ControlLayout = layoutControls({ ...view, touch: view.touchable ?? view.touch })): ArenaPlan {
  const aspect = clamp(view.width / view.height, ASPECT_MIN, ASPECT_MAX);
  const width = Math.round(Math.sqrt(ARENA_AREA * aspect));
  const height = Math.round(ARENA_AREA / width);
  const scale = Math.min(view.width / width, view.height / height);
  const ox = (view.width - width * scale) / 2;
  const oy = (view.height - height * scale) / 2;
  const toArena = (r: Rect): Rect => ({ x: (r.x - ox) / scale, y: (r.y - oy) / scale, width: r.width / scale, height: r.height / scale });

  const pads = [controls.stick, controls.guns].filter((r): r is Rect => r !== null).map(toArena);
  const hud = toArena(controls.hudRight);
  const hudBottom = hud.y + hud.height;
  const touch = pads.length > 0;
  const padTop = touch ? Math.min(...pads.map((r) => r.y)) : height;
  const tall = width / height < (touch ? 1.25 : 1);

  const k = clamp(Math.min(width, height) / 720, 0.72, 1);
  const big: Size = { w: 236 * k, h: 208 * k, r: 56 * k };
  const cay: Size = { w: 150 * k, h: 128 * k, r: 44 * k };
  let lo = 60;
  let hi = height - 60;
  const make = (id: string, look: 'grass' | 'sand', size: Size, cx: number, cy: number): IslandConfig => ({
    id,
    look,
    x: Math.round(clamp(cx - size.w / 2, EDGE, width - EDGE - size.w)),
    y: Math.round(clamp(cy - size.h / 2, lo, hi - size.h)),
    width: Math.round(size.w),
    height: Math.round(size.h),
    cornerRadius: Math.round(size.r),
  });

  let islands: IslandConfig[];
  let spawnY = (380 / 720) * height;
  if (tall) {
    const bottom = touch ? padTop : height - 64;
    const h = bottom - hudBottom;
    const f = clamp(h / 620, 0.72, 1);
    for (const s of [big, cay]) {
      s.w *= f;
      s.h *= f;
      s.r *= f;
    }
    lo = hudBottom + 8;
    hi = bottom - 8;
    islands = [
      make('north-west', 'grass', big, 0.28 * width, hudBottom + 0.17 * h),
      make('south-east', 'grass', big, 0.71 * width, hudBottom + 0.85 * h),
      make('east-cay', 'sand', cay, 0.76 * width, hudBottom + 0.3 * h),
      make('south-west-cay', 'sand', cay, 0.24 * width, hudBottom + 0.71 * h),
    ];
    spawnY = hudBottom + 0.51 * h;
  } else if (touch) {
    const mid = (hudBottom + padTop) / 2;
    const free = padTop - hudBottom - 24;
    const f = Math.min(1, free / big.h);
    big.w *= f;
    big.h *= f;
    big.r *= f;
    const slack = Math.max(0, free - big.h) * 0.25;
    const cayTop = Math.max(92 * k, controls.hudBand ? hudBottom + 8 : 0);
    // The northern cay sits between the two HUD groups, or below the band when they share one.
    const cayX = controls.hudBand ? 0.57 * width : Math.min(0.57 * width, hud.x - 8 - cay.w / 2);
    islands = [
      make('north-west', 'grass', big, 0.19 * width, mid - slack),
      make('south-east', 'grass', big, 0.81 * width, mid + slack),
      make('east-cay', 'sand', cay, cayX, cayTop + cay.h / 2),
      make('south-west-cay', 'sand', cay, 0.43 * width, height - 92 * k - cay.h / 2),
    ];
    spawnY = 0.53 * height;
  } else {
    islands = [
      make('north-west', 'grass', big, (268 / 1280) * width, (200 / 720) * height),
      make('south-east', 'grass', big, (986 / 1280) * width, (522 / 720) * height),
      make('east-cay', 'sand', cay, (1055 / 1280) * width, (182 / 720) * height),
      make('south-west-cay', 'sand', cay, (285 / 1280) * width, (564 / 720) * height),
    ];
  }

  // The first press of "forward" must find open water: the ship starts in the middle of the channel
  // between the northern islands, as close to the centre of the arena as that channel allows.
  const north = islands.filter((i) => i.y < spawnY + 22);
  const west = Math.max(0, ...north.filter((i) => i.x + i.width / 2 < width / 2).map((i) => i.x + i.width));
  const east = Math.min(width, ...north.filter((i) => i.x + i.width / 2 >= width / 2).map((i) => i.x));
  const spawnX = east - west >= LANE * 2 ? clamp(width / 2, west + LANE, east - LANE) : (west + east) / 2;

  return { width, height, margin: 8, islands, playerSpawn: { x: Math.round(spawnX), y: Math.round(spawnY), heading: -Math.PI / 2 } };
}

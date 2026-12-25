import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { IslandConfig } from '../../config/gameplay';
import type { ShipKind } from '../../simulation/types';
import { castShadow } from '../../../ui/felt/collage';
import { dyedSheet, FIBRE_TILE } from '../../../ui/felt/fibres';
import { FELT } from '../palette';
import {
  bakeAimThread, bakeBarStrip, bakeBuoy, bakeGlyph, bakeReticle, bakeRope, GLYPH_FONT, GLYPHS, STRIP,
} from './markers';
import {
  bakeAlert, bakeBall, bakeBarBacking, bakeBlast, bakeFlame, bakeIsland, bakePlank, bakePlayerRing, bakeRing, bakeSeam, bakeShip, bakeShock, bakeTrail, bakeTuft, bakeWave,
  BAR_STEPS, type DamageStage,
} from './props';

export interface ShipTextures {
  hull: Texture;
  sails: Texture;
  shadow: Texture;
}

export interface Glyph {
  texture: Texture;
  /** Distance to the next character, in label units. */
  advance: number;
}

/** The sea keeps a calmer nap than the props, so ships stand out. */
const SEA_NAP = 0.62;

/**
 * Dye of the sea sheets relative to FELT.ocean, close together on purpose: the seams must read as
 * layered cloth, never as a border.
 */
export const SEA_TINTS = [0xffffff, 0xf1f7fb, 0xe4eff7] as const;

/** Health bar sizes and colours in use; all of them are baked before a match. */
export const BARS = { player: { width: 64, colors: [FELT.green, FELT.amber, FELT.red] }, enemy: { width: 48, colors: [FELT.red] } } as const;

/** Alternative sets of loose fibres on healthy ships, swapped on the stop-motion beat. */
const SHIP_TAKES = 2;
const takesOf = (stage: DamageStage) => (stage < 2 ? SHIP_TAKES : 1);
const KINDS: readonly ShipKind[] = ['player', 'chaser', 'shooter'];
const STAGES: readonly DamageStage[] = [0, 1, 2, 3];

/** Milliseconds of baking per slice: small while a menu or a match is on screen, larger behind the loading screen. */
const SLICE = { idle: { bake: 5, rest: 24 }, urgent: { bake: 14, rest: 0 } } as const;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The digits are cut along the game font; without it they fall back to the system one. */
const fontReady = () => Promise.race([document.fonts.load(GLYPH_FONT, GLYPHS).catch(() => []), pause(3000)]);

/**
 * All felt textures for one screen density (`unit` = device pixels per world unit). Everything is
 * baked once on a 2D canvas and then drawn as plain sprites: no filter runs per frame. A kit bakes
 * itself in short slices on its own timer, so neither the menu's 12 fps ticker nor a match waits for it.
 */
export class FeltKit {
  private readonly cache = new Map<string, Texture>();
  private readonly crops = new Map<string, Texture>();
  private readonly ships = new Map<string, ShipTextures>();
  private readonly glyphs = new Map<string, Glyph>();
  private readonly queued = new Set<string>();
  private tasks: Array<() => void>;
  private done = 0;
  private baking = false;
  private destroyed = false;
  private waiters: Array<{ progress: (ratio: number) => void; resolve: () => void; reject: (error: unknown) => void }> = [];
  /** Called whenever an island asked for with `island()` has been baked. */
  readonly onIsland = new Set<() => void>();
  users = 0;

  /**
   * @param unit Device pixels per world unit.
   * @param labelScale How much bars and digits are enlarged on small screens.
   */
  constructor(
    readonly unit: number,
    readonly labelScale = 1,
  ) {
    this.tasks = [
      () => this.sea,
      ...SEA_TINTS.map((tint) => () => this.seam(tint)),
      ...[0, 1, 2].map((i) => () => this.wave(i)),
      ...STAGES.flatMap((stage) => KINDS.flatMap((kind) => Array.from({ length: takesOf(stage) }, (_, take) => () => this.ship(kind, stage, take)))),
      ...[0, 1, 2].map((i) => () => this.tuft(i)),
      () => this.ring,
      () => this.shock,
      () => this.playerRing,
      () => this.ball('player'),
      () => this.ball('enemy'),
      () => this.trail(0),
      () => this.trail(1),
      () => this.alert,
      () => this.aimThread,
      () => this.reticle,
      ...[0, 1, 2].map((frame) => () => this.blastFrame(frame)),
      ...[0, 1].map((i) => () => this.flame(i)),
      ...[0, 1, 2, 3].map((i) => () => this.plank(i)),
      ...Object.values(BARS).flatMap(({ width, colors }) => [() => this.barBacking(width), ...colors.map((color) => () => this.barStrip(width, color, BAR_STEPS))]),
      ...[...GLYPHS].map((char) => () => this.glyph(char)),
    ];
    void this.bake();
  }

  /* --------------------------------------------------------------- baking */

  /** True while the kit is good enough for `unit`: up to a quarter denser or coarser is not visible. */
  fits(unit: number) {
    const ratio = clampUnit(unit) / this.unit;
    return ratio <= 1.25 && ratio >= 0.8;
  }

  /** Bakes everything that is still missing, faster than in the background. Rejects if a piece fails; call again to retry. */
  finish(progress: (ratio: number) => void = () => {}): Promise<void> {
    return new Promise((resolve, reject) => {
      this.waiters.push({ progress, resolve, reject });
      this.report();
      void this.bake();
    });
  }

  private report() {
    const total = this.done + this.tasks.length;
    for (const waiter of this.waiters) waiter.progress(total ? this.done / total : 1);
  }

  private async bake() {
    if (this.baking) return;
    this.baking = true;
    let failure: { error: unknown } | null = null;
    await fontReady();
    while (this.tasks.length > 0 && !this.destroyed && !failure) {
      const slice = this.waiters.length ? SLICE.urgent : SLICE.idle;
      const start = performance.now();
      do {
        const task = this.tasks.shift()!;
        try {
          task();
          this.done += 1;
        } catch (error) {
          this.tasks.unshift(task);
          failure = { error };
        }
      } while (!failure && this.tasks.length > 0 && performance.now() - start < slice.bake);
      this.report();
      await pause(slice.rest);
    }
    this.baking = false;
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters) {
      if (failure) waiter.reject(failure.error);
      else waiter.resolve();
    }
    if (failure && !waiters.length) console.warn('A felt piece could not be baked.', failure.error);
  }

  private wrap(canvas: HTMLCanvasElement, label: string, resolution = this.unit): Texture {
    const source = new CanvasSource({ resource: canvas, scaleMode: 'linear', label });
    // Set afterwards on purpose: given a fractional resolution, the constructor recomputes the canvas
    // size with a rounding error and then "resizes" the canvas, which wipes the baked piece.
    source.resolution = resolution;
    return new Texture({ source });
  }

  private get(key: string, bake: () => HTMLCanvasElement, resolution = this.unit): Texture {
    let texture = this.cache.get(key);
    if (!texture) {
      texture = this.wrap(bake(), key, resolution);
      this.cache.set(key, texture);
    }
    return texture;
  }

  /** A seamless strip at one texel per device pixel: the tiling sprite undoes the world scale. */
  private tile(key: string, bake: () => HTMLCanvasElement): Texture {
    let texture = this.cache.get(key);
    if (!texture) {
      texture = new Texture({ source: new CanvasSource({ resource: bake(), scaleMode: 'linear', addressMode: 'repeat', label: key }) });
      this.cache.set(key, texture);
    }
    return texture;
  }

  /* --------------------------------------------------------------- sea and islands */

  get sea() {
    return this.tile('sea', () => dyedSheet(FELT.ocean, SEA_NAP));
  }

  /** Lower edge of one sea sheet. */
  seam(tint: number) {
    return this.tile(`seam:${tint}`, () => {
      const dye = [16, 8, 0].reduce((sum, s) => sum | (Math.round((((FELT.ocean >> s) & 255) * ((tint >> s) & 255)) / 255) << s), 0);
      return bakeSeam(dye, SEA_NAP, FIBRE_TILE, this.unit);
    });
  }

  rope = (axis: 'x' | 'y') => this.tile(`rope:${axis}`, () => bakeRope(axis, this.unit));

  /** The island if it is baked; otherwise null, and it is baked next, one island per task (see `onIsland`). */
  island(config: IslandConfig, index: number): Texture | null {
    const key = `island:${config.id}:${config.width}x${config.height}`;
    const ready = this.cache.get(key);
    if (ready) return ready;
    if (!this.queued.has(key)) {
      this.queued.add(key);
      this.tasks.unshift(() => {
        this.get(key, () => bakeIsland(config, index, this.unit));
        for (const listener of [...this.onIsland]) listener();
      });
      void this.bake();
    }
    return null;
  }

  /* --------------------------------------------------------------- ships and effects */

  /** `beat` picks the set of loose fibres. */
  ship(kind: ShipKind, stage: DamageStage, beat: number): ShipTextures {
    const take = beat % takesOf(stage);
    const key = `${kind}:${stage}:${take}`;
    let ship = this.ships.get(key);
    if (!ship) {
      const baked = bakeShip(kind, stage, take, this.unit);
      // Only the loose fibres differ between takes: they share one shadow.
      const shadow = take === 0 ? this.wrap(castShadow(baked.pile, 4 * this.unit), `shadow:${key}`) : this.ship(kind, stage, 0).shadow;
      ship = { hull: this.wrap(baked.hull, `hull:${key}`), sails: this.wrap(baked.sails, `sails:${key}`), shadow };
      this.ships.set(key, ship);
    }
    return ship;
  }

  tuft = (take: number) => this.get(`tuft:${take % 3}`, () => bakeTuft(take % 3, this.unit));
  flame = (take: number) => this.get(`flame:${take % 2}`, () => bakeFlame(take % 2, this.unit));
  plank = (take: number) => this.get(`plank:${take % 4}`, () => bakePlank(take % 4, this.unit));
  wave = (take: number) => this.get(`wave:${take % 3}`, () => bakeWave(take % 3, this.unit));
  ball = (owner: 'player' | 'enemy') => this.get(`ball:${owner}`, () => bakeBall(owner === 'player' ? 0x34363f : 0x7c2a26, this.unit));
  get ring() {
    return this.get('ring', () => bakeRing(this.unit));
  }
  get shock() {
    return this.get('shock', () => bakeShock(this.unit));
  }
  get playerRing() {
    return this.get('player-ring', () => bakePlayerRing(this.unit));
  }
  private blastFrame = (frame: number) => this.get(`blast:${frame}`, () => bakeBlast(frame, this.unit));
  get blast() {
    return [0, 1, 2].map(this.blastFrame);
  }

  /* --------------------------------------------------------------- markers */

  trail = (take: number) => this.get(`trail:${take % 2}`, () => bakeTrail(take % 2, this.unit));
  get aimThread() {
    return this.tile('aim-thread', () => bakeAimThread(this.unit));
  }
  get reticle() {
    return this.get('reticle', () => bakeReticle(this.unit));
  }
  get buoy() {
    return this.get('buoy', () => bakeBuoy(this.unit));
  }

  /** Bars and digits are enlarged on small screens, so they get the texels for it. */
  private get labelUnit() {
    return this.unit * this.labelScale;
  }

  get alert() {
    return this.get('alert', () => bakeAlert(this.labelUnit), this.labelUnit);
  }
  barBacking = (width: number) => this.get(`bar:${width}`, () => bakeBarBacking(width, this.labelUnit), this.labelUnit);

  /** Coloured strip cropped to `level` sixteenths; every level shares one baked strip. */
  barStrip(width: number, color: number, level: number): Texture {
    const key = `strip:${width}:${color}`;
    const full = this.get(key, () => bakeBarStrip(width, color, this.labelUnit), this.labelUnit);
    if (level >= BAR_STEPS) return full;
    const crop = `${key}:${level}`;
    let texture = this.crops.get(crop);
    if (!texture) {
      texture = new Texture({ source: full.source, frame: new Rectangle(0, 0, STRIP.pad + (width * level) / BAR_STEPS, full.height), label: crop });
      this.crops.set(crop, texture);
    }
    return texture;
  }

  glyph(char: string): Glyph {
    let glyph = this.glyphs.get(char);
    if (!glyph) {
      const { canvas, advance } = bakeGlyph(char, this.labelUnit);
      glyph = { texture: this.wrap(canvas, `glyph:${char}`, this.labelUnit), advance };
      this.glyphs.set(char, glyph);
    }
    return glyph;
  }

  /** Every baked texture, so a match can upload them all before its first frame. */
  textures(): Texture[] {
    return [...this.cache.values(), ...[...this.ships.values()].flatMap((s) => [s.hull, s.sails, s.shadow]), ...[...this.glyphs.values()].map((g) => g.texture)];
  }

  destroy() {
    this.destroyed = true;
    this.tasks = [];
    this.onIsland.clear();
    for (const texture of this.crops.values()) texture.destroy(false);
    for (const texture of new Set(this.textures())) texture.destroy(true);
    for (const map of [this.cache, this.crops, this.ships, this.glyphs]) map.clear();
  }
}

/** Above this the wool would outgrow phone memory for no visible gain; the canvas itself is capped at 2x. */
const MAX_UNIT = 2;
const clampUnit = (unit: number) => Math.max(0.4, Math.min(MAX_UNIT, unit));

const inUse = new Set<FeltKit>();
/** The last kit nobody uses: the next scene usually wants exactly this one. */
let parked: FeltKit | null = null;

/** The menu backdrop and every match share one kit, so a match starts with its textures already baked. */
export function acquireFeltKit(unit: number, labelScale = 1): FeltKit {
  let kit = [...inUse, ...(parked ? [parked] : [])].find((k) => k.fits(unit));
  if (parked && parked !== kit) parked.destroy();
  parked = null;
  kit ??= new FeltKit(clampUnit(unit), labelScale);
  kit.users += 1;
  inUse.add(kit);
  return kit;
}

export function releaseFeltKit(kit: FeltKit) {
  kit.users -= 1;
  if (kit.users > 0) return;
  inUse.delete(kit);
  if (inUse.size > 0) {
    kit.destroy();
    return;
  }
  parked?.destroy();
  parked = kit;
}

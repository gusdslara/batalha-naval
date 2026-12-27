import { BufferAttribute, BufferGeometry, Group, type Material } from 'three/webgpu';
import type { ClayMesh } from '../../../clay/kiln';
import type { Model } from '../../../clay/shape';
import type { IslandConfig } from '../../config/gameplay';
import type { ShipKind } from '../../simulation/types';
import { formOf, type Form } from '../../simulation/landform';
import type { Crater } from '../../simulation/terrain';
import { fontReady, glyphModel, glyphOutline, GLYPHS } from './glyphs';
import { KilnPool } from './KilnPool';
import { clayMaterial, PUPPET_SKIN, seaMaterial, SKIN_SIZE, skinTexture } from './material';
import { tileModel, tilesOf, type Tile } from './islands';
import { LANDMARKS, type LandmarkName } from './landmarks';
import { SMALL, type SmallName } from './models';
import { bends, FIGURE_COUNT, FIGURES, hasCoarse, waits, type FigureName } from './pirates';
import { shipModel, type DamageStage } from './ships';
import { Pieces } from './Pieces';
import { quality } from './quality';

export const SHIP_KINDS: readonly ShipKind[] = ['player', 'chaser', 'shooter', 'sloop', 'mortar', 'galleon'];
const STAGES: readonly DamageStage[] = [0, 1, 2, 3];
/** Most enemies alive at once plus wrecks still going under. */
const FLEET = 16;
const COUNT: Partial<Record<SmallName, number>> = { ball: 1300, shot: 90, plank: 110, ring: 80, rope: 400, playerRing: 1, buoy: 40, barPlayer: 1, fillPlayer: 1, coin: 70, bush: 90, star: 60, bomb: 32, lava: 16, mark: 32, barrel: 40 };
/** How many of a thing the islands around a ship can show at once. */
const STANDING: Partial<Record<LandmarkName, number>> = { palm0: 80, palm1: 80, tree0: 70, tree1: 70, stump: 60, pebble: 500, tuft: 500, flower: 240, rubble: 60, flagstone: 160, timber: 40, fern: 60, crab: 30 };
/** Signs over the scene cast no shadow on it. */
const SIGNS: readonly SmallName[] = ['barPlayer', 'barEnemy', 'fillPlayer', 'fillEnemy', 'barBig', 'fillBig', 'reticle', 'playerRing', 'mark', 'arrow', 'sign', 'anchor', 'skull', 'flame', 'star', 'horseshoe'];
/** Enough for the sea of a match and the next one, which is modelled while the player reads the menu. */
const ISLANDS_KEPT = 34;
/** Islands this close to the start are waited for (units). */
const FIRST_REACH = 1100;

/** Ground of one island: the tiles it is made of, in its own frame. */
export interface Ground {
  readonly tiles: ReadonlyArray<Tile & { pieces: Pieces }>;
}

interface Glyph {
  pieces: Pieces;
  /** Distance to the next character. */
  advance: number;
}

const unmodelled = (error: unknown) => console.warn('An island could not be modelled.', error);

const FLOOR = { sea: -7, none: -1000 };

/**
 * Every model of the game, baked once in workers and kept for the whole visit: the menu and all
 * matches share it. Meshes are sharp at any size, so nothing is baked again when a window changes.
 */
export class ClayKit {
  /** Holds one mesh per model; the scene shows it. */
  readonly group = new Group();
  private readonly pool = new KilnPool();
  private readonly small = new Map<SmallName, Pieces>();
  private readonly ships = new Map<string, Pieces>();
  private readonly landmarks = new Map<LandmarkName, Pieces>();
  private readonly figures = new Map<FigureName, Pieces>();
  /** Coarse bodies, heads and hats for pirates seen from over the table. */
  private readonly farFigures = new Map<FigureName, Pieces>();
  /** The same clay with finer prints: puppets are small, and the camera comes close. */
  private fineClay: Material | null = null;
  /** And the same for limbs, which bend at their joints. */
  private bentClay: Material | null = null;
  private readonly glyphs = new Map<string, Glyph>();
  private readonly islands = new Map<string, Ground>();
  private readonly pending = new Map<string, Promise<Ground>>();
  /** Tiles that shots have changed; they belong to one match. */
  private readonly broken = new Set<Pieces>();
  private readonly tasks: Array<() => Promise<void>>;
  /** What nobody has to wait for: the faces with their mouths open, baked once everything else is. */
  private readonly later: Array<() => Promise<void>>;
  private resting: Promise<void> | null = null;
  private thumbing: Promise<void> | null = null;
  /** Asks for the skin at the size of a thumb, once; after a failure the next call asks again. */
  private press: () => Promise<void> = () => Promise.resolve();
  private readonly total: number;
  private props: Material | null = null;
  seaMaterial: Material | null = null;
  private done = 0;
  private baking: Promise<void> | null = null;
  private readonly watchers = new Set<(ratio: number) => void>();
  /** Called when a piece the scene is waiting for has been baked. */
  readonly onPiece = new Set<() => void>();

  constructor() {
    this.group.name = 'clay';
    const g = quality.grain;
    const ship = (kind: ShipKind, stage: DamageStage) => async () => {
      this.ships.set(`${kind}${stage}`, await this.bake(`${kind}${stage}`, shipModel(kind, stage, g), kind === 'player' ? 1 : kind === 'galleon' ? 2 : FLEET, SHIP_KINDS.indexOf(kind) + 3, FLOOR.sea));
    };
    const names = Object.keys(FIGURES) as FigureName[];
    const figure = (name: FigureName, i: number) => async () => {
      const mesh = await this.pool.model({ ...FIGURES[name](Math.max(1, g * 0.62)).recipe(), floor: FLOOR.none, seed: 140 + i });
      this.figures.set(name, this.add(name, mesh, FIGURE_COUNT[name] ?? 12, name !== 'cloud', name === 'cloud' ? this.props! : bends(name) ? this.bentClay! : this.fineClay!, bends(name)));
    };
    this.later = names.flatMap((name, i) => (waits(name) ? [figure(name, i)] : []));
    // What a match needs first comes first; wrecks and digits can wait a moment.
    this.tasks = [
      ...(Object.keys(LANDMARKS) as LandmarkName[]).map((name, i) => async () => void this.landmarks.set(name, await this.bake(name, LANDMARKS[name](g), STANDING[name] ?? 24, 60 + i, -3))),
      ...STAGES.flatMap((stage) => SHIP_KINDS.map((kind) => ship(kind, stage))),
      ...(Object.keys(SMALL) as SmallName[]).map((name, i) => async () => {
        // Large counts of tiny balls do not need finer cells on strong machines.
        const model = SMALL[name](name === 'ball' ? Math.max(1.15, g * 0.8) : Math.max(1, g * 0.75));
        this.small.set(name, await this.bake(name, model, COUNT[name] ?? 24, 20 + i, FLOOR.none, !SIGNS.includes(name)));
      }),
      ...names.flatMap((name, i) => (waits(name) ? [] : [figure(name, i)])),
      ...names.filter(hasCoarse).map((name, i) => async () => {
        const mesh = await this.pool.model({ ...FIGURES[name](Math.max(2.6, g * 1.7)).recipe(), floor: FLOOR.none, seed: 140 + i });
        this.farFigures.set(name, this.add(`far_${name}`, mesh, FIGURE_COUNT[name] ?? 12, true, bends(name) ? this.bentClay! : this.fineClay!, bends(name)));
      }),
      ...[...GLYPHS].map((char) => async () => {
        await fontReady();
        const { mask, advance } = glyphOutline(char);
        const { parts, ops } = glyphModel(Math.max(1, g * 0.7)).recipe();
        const mesh = await this.pool.model({ parts, ops, floor: FLOOR.none, seed: 7, stencil: mask });
        this.glyphs.set(char, { pieces: this.add(char, mesh, 40, false), advance });
      }),
    ];
    this.total = this.tasks.length + 1;
    void this.start().catch(() => {}); // whoever needs the kit asks with finish()
  }

  /* --------------------------------------------------------------- baking */

  private async bake(name: string, model: Model, count: number, seed: number, floor: number, shadow = true) {
    return this.add(name, await this.pool.model({ ...model.recipe(), floor, seed }), count, shadow);
  }

  private add(name: string, mesh: ClayMesh, count: number, shadow = true, clay: Material = this.props!, bends = false) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.position, 3));
    geometry.setAttribute('normal', new BufferAttribute(mesh.normal, 3));
    geometry.setAttribute('color', new BufferAttribute(mesh.color, 4));
    geometry.setIndex(new BufferAttribute(mesh.index, 1));
    const pieces = new Pieces(geometry, clay, count, { shadow, name, bends });
    this.group.add(pieces.mesh);
    return pieces;
  }

  private making: Promise<void> | null = null;
  /** Fingerprints and materials: the sea can be shown as soon as these are there. */
  materials(): Promise<void> {
    if (this.props) return Promise.resolve();
    this.making ??= (async () => {
      const [printed, plain] = await Promise.all([this.pool.skin(SKIN_SIZE, 11, 3), this.pool.skin(SKIN_SIZE, 29, 0)]);
      const print = skinTexture(printed);
      // The fine marks are four times the picture: the sea is not kept waiting for them. Until they come the clay is smooth.
      const smooth = new Uint8Array(PUPPET_SKIN.size * PUPPET_SKIN.size * 4).fill(128);
      const thumb = skinTexture(smooth, PUPPET_SKIN.size);
      this.press = () =>
        (this.thumbing ??= this.pool.skin(PUPPET_SKIN.size, PUPPET_SKIN.seed, PUPPET_SKIN.prints).then(
          (pixels) => {
            smooth.set(pixels);
            thumb.needsUpdate = true;
            this.tell();
          },
          (error: unknown) => {
            // Smooth clay is still clay; the next time the kiln is asked to finish, it tries again.
            console.warn('The fine marks could not be pressed.', error);
            this.thumbing = null;
          },
        ));
      void this.press();
      this.seaMaterial = seaMaterial(skinTexture(plain), print);
      this.props = clayMaterial({ wide: { skin: print, print: 150 }, thumb });
      this.fineClay = clayMaterial({ thumb });
      this.bentClay = clayMaterial({ thumb, bends: true });
      this.tick();
    })().finally(() => (this.making = null));
    return this.making;
  }

  private tick() {
    this.done += 1;
    for (const watch of this.watchers) watch(this.done / this.total);
    this.tell();
  }

  /** Bakes what is missing. After a failure the next call takes up the same pieces again. */
  private start(): Promise<void> {
    this.baking ??= (async () => {
      await this.materials();
      const lane = async () => {
        for (let task = this.tasks.shift(); task; task = this.tasks.shift()) {
          try {
            await task();
          } catch (error) {
            this.tasks.unshift(task);
            throw error;
          }
          this.tick();
        }
      };
      const lanes = await Promise.allSettled(Array.from({ length: this.pool.size }, lane));
      const failure = lanes.find((l) => l.status === 'rejected');
      // A lane that was waiting for a slow piece when the others failed goes on and may have baked everything since:
      // then nothing is missing, and an old failure must not spoil the try that mended it.
      if (failure && this.tasks.length > 0) throw failure.reason;
    })().finally(() => (this.baking = null));
    return this.baking;
  }

  /** Resolves when every model a match needs is ready. The faces that wait are baked after that, in the background. */
  async finish(progress: (ratio: number) => void = () => {}) {
    this.watchers.add(progress);
    try {
      progress(this.done / this.total);
      while (this.done < this.total) await this.start();
    } finally {
      this.watchers.delete(progress);
    }
    void this.settle().catch(() => {});
  }

  /** Resolves when nothing at all is left in the kiln: for pictures that have to come out the same every time. */
  async settle() {
    while (this.done < this.total) await this.start();
    this.resting ??= (async () => {
      const lane = async () => {
        for (let task = this.later.shift(); task; task = this.later.shift()) {
          try {
            await task();
          } catch (error) {
            // A pirate without this face keeps its mouth shut.
            console.warn('A face could not be modelled.', error);
          }
        }
        this.tell();
      };
      await Promise.all(Array.from({ length: this.pool.size }, lane));
    })();
    await Promise.all([this.resting, this.press()]);
  }

  /* --------------------------------------------------------------- pieces */

  /** Null while it is still in the kiln. */
  piece = (name: SmallName) => this.small.get(name) ?? null;
  ship = (kind: ShipKind, stage: DamageStage) => this.ships.get(`${kind}${stage}`) ?? null;
  landmark = (name: LandmarkName) => this.landmarks.get(name) ?? null;
  /** A piece of a puppet, or of what puppets handle on board. */
  figure = (name: FigureName) => this.figures.get(name) ?? null;
  farFigure = (name: FigureName) => this.farFigures.get(name) ?? this.figures.get(name) ?? null;
  glyph = (char: string) => this.glyphs.get(char) ?? null;

  /** The ground of an island if it is baked; otherwise null, and it is baked next (see `onPiece`). */
  island(config: IslandConfig): Ground | null {
    const form = formOf(config);
    const ready = this.islands.get(form.key);
    if (!ready) this.bakeIsland(form).catch(unmodelled);
    return ready ?? null;
  }

  private bakeIsland(form: Form): Promise<Ground> {
    const { key } = form;
    const known = this.islands.get(key);
    if (known) {
      // Last used, last to go.
      this.islands.delete(key);
      this.islands.set(key, known);
      return Promise.resolve(known);
    }
    let job = this.pending.get(key);
    if (!job) {
      job = (async () => {
        await this.materials();
        const tiles = await Promise.all(tilesOf(form).map(async (tile, i) => ({ ...tile, pieces: await this.bakeTile(`${key}/${i}`, form, tile, [], form.height) })));
        const ground: Ground = { tiles };
        this.islands.set(key, ground);
        for (const [old, unused] of this.islands) {
          if (this.islands.size <= ISLANDS_KEPT) break;
          this.islands.delete(old);
          for (const { pieces } of unused.tiles) pieces.dispose();
        }
        this.tell();
        return ground;
      })().finally(() => this.pending.delete(key));
      this.pending.set(key, job);
    }
    return job;
  }

  private async bakeTile(name: string, form: Form, tile: Tile, craters: readonly Crater[], height: Float32Array): Promise<Pieces> {
    const { model, cut } = tileModel(form, tile, craters, height, quality.grain);
    // All tiles share one seed: the lumps of one go on in the next.
    return this.add(name, await this.pool.model({ ...model.recipe(), floor: FLOOR.sea, seed: 5, cut }), 1);
  }

  /** A tile as shots have left it. Give it back with `discard`, and `tell` once it has taken its place. */
  async breakTile(form: Form, tile: Tile, craters: readonly Crater[], height: Float32Array): Promise<Pieces> {
    const pieces = await this.bakeTile(`${form.key}/broken`, form, tile, craters, height);
    this.broken.add(pieces);
    return pieces;
  }
  discard(pieces: Pieces) {
    this.broken.delete(pieces);
    pieces.dispose();
  }

  /** Something new can be shown. */
  tell() {
    for (const listener of [...this.onPiece]) listener();
  }

  /** Models the islands of an arena, nearest to `start` first. Resolves when all those in reach of the first minute are there. */
  async prepare(islands: readonly IslandConfig[], start?: { x: number; y: number }) {
    const jobs = islands
      .map((island) => ({ island, far: start ? Math.hypot(island.x + island.width / 2 - start.x, island.y + island.height / 2 - start.y) : 0 }))
      .sort((a, b) => a.far - b.far)
      .map(({ island, far }) => ({ far, job: this.bakeIsland(formOf(island)) }));
    const late = jobs.filter(({ far }) => far > FIRST_REACH);
    // They are asked for again when they come into view.
    for (const { job } of late) job.catch(unmodelled);
    await Promise.all(jobs.filter(({ far }) => far <= FIRST_REACH).map(({ job }) => job));
  }

  get all(): Pieces[] {
    return [...this.small.values(), ...this.ships.values(), ...this.landmarks.values(), ...this.figures.values(), ...this.farFigures.values(), ...[...this.glyphs.values()].map((g) => g.pieces), ...[...this.islands.values()].flatMap((g) => g.tiles.map((t) => t.pieces)), ...this.broken];
  }

  /** What the scene costs right now: triangles and draw calls, without shadows (they draw most of it once more). */
  census() {
    const shown = this.all.filter((pieces) => pieces.mesh.visible);
    return { triangles: shown.reduce((sum, pieces) => sum + pieces.triangles, 0), drawCalls: shown.length };
  }

  begin() {
    for (const pieces of this.all) pieces.begin();
  }
  end() {
    for (const pieces of this.all) pieces.end();
  }
}

let kit: ClayKit | null = null;
/** One kit for the page: modelling starts with the menu and is over before most players press Play. */
export const clayKit = () => (kit ??= new ClayKit());

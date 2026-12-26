import { BufferAttribute, BufferGeometry, Group, type Material } from 'three/webgpu';
import type { ClayMesh } from '../../../clay/kiln';
import type { Model } from '../../../clay/shape';
import type { IslandConfig } from '../../config/gameplay';
import type { ShipKind } from '../../simulation/types';
import { fontReady, glyphModel, glyphOutline, GLYPHS } from './glyphs';
import { KilnPool } from './KilnPool';
import { propMaterial, seaMaterial, SKIN_SIZE, skinTexture } from './material';
import { islandModel, palmModel } from './islands';
import { SMALL, type SmallName } from './models';
import { shipModel, type DamageStage } from './ships';
import { Pieces } from './Pieces';
import { quality } from './quality';

export const SHIP_KINDS: readonly ShipKind[] = ['player', 'chaser', 'shooter', 'sloop', 'mortar', 'galleon'];
const STAGES: readonly DamageStage[] = [0, 1, 2, 3];
/** Most enemies alive at once plus wrecks still going under. */
const FLEET = 16;
const COUNT: Partial<Record<SmallName, number>> = { ball: 1300, shot: 90, plank: 110, ring: 80, rope: 400, playerRing: 1, buoy: 40, barPlayer: 1, fillPlayer: 1, coin: 70, bush: 60, star: 60, bomb: 32, lava: 16, mark: 32, barrel: 40 };
/** Signs over the scene cast no shadow on it. */
const SIGNS: readonly SmallName[] = ['barPlayer', 'barEnemy', 'fillPlayer', 'fillEnemy', 'barBig', 'fillBig', 'reticle', 'playerRing', 'mark', 'arrow', 'sign', 'anchor', 'skull', 'flame', 'star', 'horseshoe'];
/** Enough for the sea of a match and the next one, which is modelled while the player reads the menu. */
const ISLANDS_KEPT = 64;
/** Islands this close to the start are waited for (units). */
const FIRST_REACH = 1000;

interface Glyph {
  pieces: Pieces;
  /** Distance to the next character. */
  advance: number;
}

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
  private readonly palms = new Map<number, Pieces>();
  private readonly glyphs = new Map<string, Glyph>();
  private readonly islands = new Map<string, Pieces>();
  private readonly pending = new Map<string, Promise<Pieces>>();
  private readonly tasks: Array<() => Promise<void>>;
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
    // What a match needs first comes first; wrecks and digits can wait a moment.
    this.tasks = [
      ...[0, 1].map((take) => async () => void this.palms.set(take, await this.bake(`palm${take}`, palmModel(take, g), 90, 5, 0))),
      ...STAGES.flatMap((stage) => SHIP_KINDS.map((kind) => ship(kind, stage))),
      ...(Object.keys(SMALL) as SmallName[]).map((name, i) => async () => {
        // Large counts of tiny balls do not need finer cells on strong machines.
        const model = SMALL[name](name === 'ball' ? Math.max(1.15, g * 0.8) : Math.max(1, g * 0.75));
        this.small.set(name, await this.bake(name, model, COUNT[name] ?? 24, 20 + i, FLOOR.none, !SIGNS.includes(name)));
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

  private add(name: string, mesh: ClayMesh, count: number, shadow = true) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.position, 3));
    geometry.setAttribute('normal', new BufferAttribute(mesh.normal, 3));
    geometry.setAttribute('color', new BufferAttribute(mesh.color, 4));
    geometry.setIndex(new BufferAttribute(mesh.index, 1));
    const pieces = new Pieces(geometry, this.props!, count, { shadow, name });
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
      this.seaMaterial = seaMaterial(skinTexture(plain), print);
      this.props = propMaterial(print);
      this.tick();
    })().finally(() => (this.making = null));
    return this.making;
  }

  private tick() {
    this.done += 1;
    for (const watch of this.watchers) watch(this.done / this.total);
    for (const listener of [...this.onPiece]) listener();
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
      if (failure) throw failure.reason;
    })().finally(() => (this.baking = null));
    return this.baking;
  }

  /** Resolves when every model is ready. */
  async finish(progress: (ratio: number) => void = () => {}) {
    this.watchers.add(progress);
    try {
      progress(this.done / this.total);
      while (this.done < this.total) await this.start();
    } finally {
      this.watchers.delete(progress);
    }
  }

  /* --------------------------------------------------------------- pieces */

  /** Null while it is still in the kiln. */
  piece = (name: SmallName) => this.small.get(name) ?? null;
  ship = (kind: ShipKind, stage: DamageStage) => this.ships.get(`${kind}${stage}`) ?? null;
  palm = (take: number) => this.palms.get(take % 2) ?? null;
  glyph = (char: string) => this.glyphs.get(char) ?? null;

  private islandKey = (c: IslandConfig, index: number) => `${index}:${c.look}:${c.kind ?? 'plain'}:${Math.round(c.width)}x${Math.round(c.height)}`;

  /** The island if it is baked; otherwise null, and it is baked next (see `onPiece`). */
  island(config: IslandConfig, index: number): Pieces | null {
    const ready = this.islands.get(this.islandKey(config, index));
    if (!ready) this.bakeIsland(config, index).catch((error: unknown) => console.warn('An island could not be modelled.', error));
    return ready ?? null;
  }

  private bakeIsland(config: IslandConfig, index: number): Promise<Pieces> {
    const key = this.islandKey(config, index);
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
        const pieces = await this.bake(key, islandModel(config, index, quality.grain), 1, index + 1, FLOOR.sea);
        this.islands.set(key, pieces);
        for (const [old, unused] of this.islands) {
          if (this.islands.size <= ISLANDS_KEPT) break;
          this.islands.delete(old);
          unused.dispose();
        }
        for (const listener of [...this.onPiece]) listener();
        return pieces;
      })().finally(() => this.pending.delete(key));
      this.pending.set(key, job);
    }
    return job;
  }

  /** Models the islands of an arena, nearest to `start` first. Resolves when all those in reach of the first minute are there. */
  async prepare(islands: readonly IslandConfig[], start?: { x: number; y: number }) {
    const jobs = islands
      .map((island, i) => ({ island, i, far: start ? Math.hypot(island.x + island.width / 2 - start.x, island.y + island.height / 2 - start.y) : 0 }))
      .sort((a, b) => a.far - b.far)
      .map(({ island, i, far }) => ({ far, job: this.bakeIsland(island, i) }));
    const late = jobs.filter(({ far }) => far > FIRST_REACH);
    // They are asked for again when they come into view.
    for (const { job } of late) job.catch((error: unknown) => console.warn('An island could not be modelled.', error));
    await Promise.all(jobs.filter(({ far }) => far <= FIRST_REACH).map(({ job }) => job));
  }

  get all(): Pieces[] {
    return [...this.small.values(), ...this.ships.values(), ...this.palms.values(), ...[...this.glyphs.values()].map((g) => g.pieces), ...this.islands.values()];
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

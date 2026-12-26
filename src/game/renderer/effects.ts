import type { ClayKit } from './clay/ClayKit';
import type { SmallName } from './clay/models';
import { PRESENT_FPS } from './stage';

interface Bit extends Required<Omit<EmitOptions, 'frames'>> {
  frames: readonly SmallName[] | null;
  maxLife: number;
  hand: number;
}

export interface EmitOptions {
  piece: SmallName;
  /** Field coordinates, and height over the water. */
  x: number;
  y: number;
  h?: number;
  /** Seconds. Everything lives for whole stop-motion beats, one at least. */
  life: number;
  vx?: number;
  vy?: number;
  /** Upwards; `fall` pulls it back down. */
  vh?: number;
  fall?: number;
  spin?: number;
  rotation?: number;
  /** Tumbling of splinters: radians per second about the other axis. */
  tumble?: number;
  scaleFrom?: number;
  scaleTo?: number;
  /** Height as a share of the width: foam lies flat on the water. */
  flat?: number;
  tint?: number;
  glow?: number;
  /** Replacement shapes, one per beat. */
  frames?: readonly SmallName[];
  drag?: number;
  /** Clay never fades: most pieces shrink away at the end; false for rings, which are simply picked up. */
  shrink?: boolean;
}

const BEAT = 1 / PRESENT_FPS;
/** Share of the life after which a piece starts to shrink. */
const SHRINK_FROM = 0.5;

/** Where a field point lies on the stage, and how far the field is turned. */
export interface FieldPlace {
  toStage: (x: number, y: number) => { x: number; y: number };
  turn: number;
}

/**
 * Bits of clay that somebody moves by hand: they change place, size and shape only on the 12 fps
 * beat and are never transparent. When there are too many, the oldest is taken off the table.
 */
export class BitSystem {
  private readonly active: Bit[] = [];
  private clock = 0;
  private made = 0;

  constructor(private readonly cap = 400) {}

  get count() {
    return this.active.length;
  }

  emit(o: EmitOptions) {
    if (this.active.length >= this.cap) this.active.shift();
    const scaleFrom = o.scaleFrom ?? 1;
    this.active.push({
      h: 0, vx: 0, vy: 0, vh: 0, fall: 0, spin: 0, rotation: 0, tumble: 0, scaleTo: scaleFrom, flat: 1, tint: 0xffffff, glow: 0, drag: 0, shrink: true,
      ...o,
      scaleFrom,
      frames: o.frames ?? null,
      maxLife: o.life,
      hand: this.made++,
    });
  }

  update(dtSec: number) {
    this.clock += dtSec;
    while (this.clock >= BEAT - 1e-6) {
      this.clock -= BEAT;
      this.step();
    }
  }

  private step() {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]!;
      p.life -= BEAT;
      if (p.life <= 1e-6) {
        this.active.splice(i, 1);
        continue;
      }
      const damping = Math.max(0, 1 - p.drag * BEAT);
      p.vx *= damping;
      p.vy *= damping;
      p.vh -= p.fall * BEAT;
      p.x += p.vx * BEAT;
      p.y += p.vy * BEAT;
      p.h = Math.max(1, p.h + p.vh * BEAT);
      p.rotation += p.spin * BEAT;
    }
  }

  draw(kit: ClayKit, field: FieldPlace) {
    for (const p of this.active) {
      const age = p.maxLife - p.life;
      const t = age / p.maxLife;
      const frame = p.frames ? p.frames[Math.min(p.frames.length - 1, Math.round(age / BEAT))]! : p.piece;
      const gone = p.shrink && t > SHRINK_FROM ? (t - SHRINK_FROM) / (1 - SHRINK_FROM) : 0;
      const size = (p.scaleFrom + (p.scaleTo - p.scaleFrom) * t) * (1 - gone * gone * 0.85);
      const at = field.toStage(p.x, p.y);
      kit.piece(frame)?.put({
        x: at.x,
        y: p.h,
        z: at.y,
        turn: p.rotation + field.turn,
        pitch: p.tumble * age,
        size,
        stretch: [1, p.flat, 1],
        tint: p.tint,
        glow: p.glow,
        hand: p.hand * 1.618,
        boil: p.piece === 'ball' ? size * 0.07 : 0.4,
      });
    }
  }

  clear() {
    this.active.length = 0;
  }
}

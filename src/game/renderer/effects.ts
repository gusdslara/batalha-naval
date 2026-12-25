import { Container, Sprite, type Texture } from 'pixi.js';
import { PRESENT_FPS } from './stage';

interface Particle {
  sprite: Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  spin: number;
  scaleFrom: number;
  scaleTo: number;
  shrink: boolean;
  frames: readonly Texture[] | null;
  drag: number;
}

export interface EmitOptions {
  texture: Texture;
  x: number;
  y: number;
  /** Seconds. Everything lives for whole stop-motion beats, one at least. */
  life: number;
  vx?: number;
  vy?: number;
  spin?: number;
  rotation?: number;
  scaleFrom?: number;
  scaleTo?: number;
  tint?: number;
  /** Flipbook, one picture per beat. */
  frames?: readonly Texture[];
  drag?: number;
  /** Cloth never fades: most pieces shrink away at the end; false for rings, which are simply picked up. */
  shrink?: boolean;
}

const BEAT = 1 / PRESENT_FPS;
/** Share of the life after which a piece starts to shrink. */
const SHRINK_FROM = 0.55;

/**
 * Pooled pieces of felt that somebody moves by hand: they change place, size and picture only on the
 * 12 fps beat and are never transparent. No allocations after warm-up; when the pool is full the
 * oldest piece is recycled.
 */
export class ParticleSystem {
  readonly container = new Container({ label: 'particles' });
  private readonly free: Sprite[] = [];
  private readonly active: Particle[] = [];
  private clock = 0;

  constructor(private readonly cap = 400) {}

  get count() {
    return this.active.length;
  }

  emit(o: EmitOptions) {
    let sprite = this.free.pop();
    if (!sprite) {
      if (this.active.length >= this.cap) {
        sprite = this.active.shift()!.sprite;
      } else {
        sprite = new Sprite();
        sprite.anchor.set(0.5);
        this.container.addChild(sprite);
      }
    }
    const scaleFrom = o.scaleFrom ?? 1;
    sprite.texture = o.frames?.[0] ?? o.texture;
    sprite.position.set(o.x, o.y);
    sprite.rotation = o.rotation ?? 0;
    sprite.tint = o.tint ?? 0xffffff;
    sprite.scale.set(scaleFrom);
    sprite.visible = true;
    this.active.push({
      sprite,
      life: o.life,
      maxLife: o.life,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      spin: o.spin ?? 0,
      scaleFrom,
      scaleTo: o.scaleTo ?? scaleFrom,
      shrink: o.shrink ?? true,
      frames: o.frames ?? null,
      drag: o.drag ?? 0,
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
        p.sprite.visible = false;
        this.free.push(p.sprite);
        this.active.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      const damping = Math.max(0, 1 - p.drag * BEAT);
      p.vx *= damping;
      p.vy *= damping;
      p.sprite.x += p.vx * BEAT;
      p.sprite.y += p.vy * BEAT;
      p.sprite.rotation += p.spin * BEAT;
      const gone = p.shrink && t > SHRINK_FROM ? (t - SHRINK_FROM) / (1 - SHRINK_FROM) : 0;
      p.sprite.scale.set((p.scaleFrom + (p.scaleTo - p.scaleFrom) * t) * (1 - gone * gone * 0.85));
      if (p.frames) p.sprite.texture = p.frames[Math.min(p.frames.length - 1, Math.round((p.maxLife - p.life) / BEAT))]!;
    }
  }

  clear() {
    for (const p of this.active) {
      p.sprite.visible = false;
      this.free.push(p.sprite);
    }
    this.active.length = 0;
  }

  destroy() {
    this.active.length = 0;
    this.free.length = 0;
    this.container.destroy({ children: true });
  }
}

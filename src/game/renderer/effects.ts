import { Container, Sprite, type Texture } from 'pixi.js';

interface Particle {
  sprite: Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  spin: number;
  scaleFrom: number;
  scaleTo: number;
  alphaFrom: number;
  frames: Texture[] | null;
  frameRate: number;
  drag: number;
}

export interface EmitOptions {
  texture: Texture;
  x: number;
  y: number;
  life: number;
  vx?: number;
  vy?: number;
  spin?: number;
  rotation?: number;
  scaleFrom?: number;
  scaleTo?: number;
  alpha?: number;
  tint?: number;
  frames?: Texture[];
  /** Frames per second for flipbooks (stop-motion: 12). */
  frameRate?: number;
  drag?: number;
}

/**
 * Pooled sprite particles: no allocations after warm-up, so long matches don't churn the GC.
 * The pool is capped; when full, the oldest particle is recycled.
 */
export class ParticleSystem {
  readonly container = new Container({ label: 'particles' });
  private readonly free: Sprite[] = [];
  private readonly active: Particle[] = [];

  constructor(private readonly cap = 400) {}

  get count() {
    return this.active.length;
  }

  emit(o: EmitOptions) {
    let sprite = this.free.pop();
    if (!sprite) {
      if (this.active.length >= this.cap) {
        const oldest = this.active.shift()!;
        sprite = oldest.sprite;
      } else {
        sprite = new Sprite();
        sprite.anchor.set(0.5);
        this.container.addChild(sprite);
      }
    }
    sprite.texture = o.frames?.[0] ?? o.texture;
    sprite.position.set(o.x, o.y);
    sprite.rotation = o.rotation ?? 0;
    sprite.tint = o.tint ?? 0xffffff;
    sprite.alpha = o.alpha ?? 1;
    sprite.scale.set(o.scaleFrom ?? 1);
    sprite.visible = true;
    this.active.push({
      sprite,
      life: o.life,
      maxLife: o.life,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      spin: o.spin ?? 0,
      scaleFrom: o.scaleFrom ?? 1,
      scaleTo: o.scaleTo ?? o.scaleFrom ?? 1,
      alphaFrom: o.alpha ?? 1,
      frames: o.frames ?? null,
      frameRate: o.frameRate ?? 12,
      drag: o.drag ?? 0,
    });
  }

  update(dtSec: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]!;
      p.life -= dtSec;
      if (p.life <= 0) {
        p.sprite.visible = false;
        this.free.push(p.sprite);
        this.active.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      const damping = Math.max(0, 1 - p.drag * dtSec);
      p.vx *= damping;
      p.vy *= damping;
      p.sprite.x += p.vx * dtSec;
      p.sprite.y += p.vy * dtSec;
      p.sprite.rotation += p.spin * dtSec;
      p.sprite.scale.set(p.scaleFrom + (p.scaleTo - p.scaleFrom) * t);
      p.sprite.alpha = p.alphaFrom * Math.min(1, (1 - t) * 2.2);
      if (p.frames) {
        // Flipbooks advance on the stop-motion beat, not every display frame.
        const index = Math.min(p.frames.length - 1, Math.floor((p.maxLife - p.life) * p.frameRate));
        p.sprite.texture = p.frames[index]!;
      }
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

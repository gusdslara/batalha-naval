import { BitmapFont, BitmapText, Cache, Container, Graphics } from 'pixi.js';
import { FELT } from './palette';
import { WORLD_HEIGHT, WORLD_WIDTH } from './stage';

/**
 * Presentation-only "game feel": camera kick, directional shake, hit-stop and flash.
 * Nothing here touches the simulation: rules, timers and collisions keep their fixed 60 Hz step.
 */
export class Camera {
  private shakeTime = 0;
  private shakeDuration = 1;
  private shakeStrength = 0;
  private shakeDirX = 0;
  private shakeDirY = 0;
  private kickX = 0;
  private kickY = 0;
  private freeze = 0;
  private flashLevel = 0;
  readonly flash = new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0xffffff);

  constructor(private readonly enabled: boolean) {
    this.flash.alpha = 0;
    this.flash.eventMode = 'none';
  }

  /** Damped oscillation along `angle` (radians), or omnidirectional when omitted. */
  shake(time: number, strength: number, angle?: number) {
    if (!this.enabled || strength < this.shakeStrength * (this.shakeTime / this.shakeDuration)) return;
    this.shakeTime = this.shakeDuration = time;
    this.shakeStrength = strength;
    if (angle === undefined) {
      this.shakeDirX = this.shakeDirY = 0;
    } else {
      this.shakeDirX = Math.cos(angle);
      this.shakeDirY = Math.sin(angle);
    }
  }

  /** Instant nudge that springs back (recoil of the camera, opposite to a shot). */
  kick(angle: number, distance: number) {
    if (!this.enabled) return;
    this.kickX -= Math.cos(angle) * distance;
    this.kickY -= Math.sin(angle) * distance;
  }

  /** Freezes ship poses and particles for a few frames on big hits. The simulation keeps running. */
  hitStop(seconds: number, flash = 0.14) {
    if (!this.enabled) return;
    this.freeze = Math.max(this.freeze, seconds);
    this.flashLevel = Math.max(this.flashLevel, flash);
  }

  /** Returns true while the presentation is frozen. */
  update(dt: number, target: Container): boolean {
    const frozen = this.freeze > 0;
    this.freeze = Math.max(0, this.freeze - dt);
    this.flashLevel = Math.max(0, this.flashLevel - dt * 1.6);
    this.flash.alpha = this.flashLevel;

    const spring = Math.exp(-dt * 16);
    this.kickX *= spring;
    this.kickY *= spring;

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / this.shakeDuration;
      const s = this.shakeStrength * decay * decay;
      const phase = (this.shakeDuration - this.shakeTime) * 48;
      if (this.shakeDirX || this.shakeDirY) {
        const along = Math.sin(phase) * s;
        const across = Math.sin(phase * 1.7 + 1) * s * 0.3;
        sx = this.shakeDirX * along - this.shakeDirY * across;
        sy = this.shakeDirY * along + this.shakeDirX * across;
      } else {
        sx = Math.sin(phase) * s;
        sy = Math.cos(phase * 1.3) * s;
      }
    } else {
      this.shakeStrength = 0;
    }
    target.position.set(sx + this.kickX, sy + this.kickY);
    return frozen;
  }

  reset(target: Container) {
    this.shakeTime = this.freeze = this.flashLevel = this.kickX = this.kickY = this.shakeStrength = 0;
    this.flash.alpha = 0;
    target.position.set(0, 0);
  }
}

interface Floater {
  text: BitmapText;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  vy: number;
  size: number;
  /** Optional destination (score counter): the label flies there after a short hold. */
  tx: number | null;
  ty: number;
}

/** Name of the bitmap font shared by every in-arena label (damage numbers, "+1", ram warning). */
export const LABEL_FONT = 'felt-label';

/**
 * Installs the label font once per page and reuses it across matches. Letting PixiJS build dynamic
 * fonts from a style object created a new font (and canvas) per session, which the memory cycles caught.
 */
export function ensureLabelFont() {
  if (Cache.has(`${LABEL_FONT}-bitmap`)) return;
  BitmapFont.install({
    name: LABEL_FONT,
    style: { fontFamily: 'Fredoka', fontWeight: '700', fontSize: 30, fill: 0xffffff, stroke: { color: FELT.threadDark, width: 6, join: 'round' } },
    chars: [['0', '9'], '+-!'],
    resolution: 2,
  });
}

export const LABEL_STYLE = { fontFamily: LABEL_FONT, fontSize: 26 } as const;

/** Pooled bitmap labels for damage numbers and "+1" pickups (no per-hit canvas re-rasterising). */
export class FloatingText {
  readonly container = new Container({ label: 'floaters' });
  private readonly free: BitmapText[] = [];
  private readonly active: Floater[] = [];

  constructor(
    private readonly reducedMotion: boolean,
    private readonly cap = 18,
  ) {}

  get count() {
    return this.active.length;
  }

  spawn(label: string, x: number, y: number, tint: number, options: { size?: number; target?: { x: number; y: number }; life?: number } = {}) {
    let text = this.free.pop();
    if (!text) {
      if (this.active.length >= this.cap) {
        text = this.active.shift()!.text;
      } else {
        text = new BitmapText({ text: label, style: LABEL_STYLE, anchor: 0.5 });
        this.container.addChild(text);
      }
    }
    text.text = label;
    text.tint = tint;
    text.visible = true;
    text.alpha = 1;
    text.position.set(x, y);
    text.rotation = 0;
    const size = options.size ?? 1;
    text.scale.set(size);
    const life = options.life ?? (options.target ? 1 : 0.8);
    this.active.push({ text, life, maxLife: life, x, y, vy: -55, size, tx: options.target?.x ?? null, ty: options.target?.y ?? 0 });
  }

  update(dt: number, beat: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const f = this.active[i]!;
      f.life -= dt;
      if (f.life <= 0) {
        f.text.visible = false;
        this.free.push(f.text);
        this.active.splice(i, 1);
        continue;
      }
      const t = 1 - f.life / f.maxLife;
      const base = f.size;
      if (this.reducedMotion) {
        f.text.alpha = Math.min(1, (1 - t) * 3);
        continue;
      }
      // Pop in (overshoot), then settle; a hand-placed tilt that changes on the 12 fps beat.
      const pop = t < 0.15 ? 1 + 0.6 * Math.sin((t / 0.15) * Math.PI) : 1;
      f.text.scale.set(base * pop);
      f.text.rotation = ((beat * 7919 + i * 31) % 7 - 3) * 0.02;
      if (f.tx !== null && t > 0.35) {
        const k = (t - 0.35) / 0.65;
        const ease = k * k * k;
        f.text.position.set(f.x + (f.tx - f.x) * ease, f.y - 24 + (f.ty - f.y + 24) * ease);
        f.text.scale.set(base * (1 - ease * 0.45));
        f.text.alpha = 1 - Math.max(0, k - 0.8) * 5;
      } else {
        const rise = f.tx !== null ? Math.min(1, t / 0.35) * 24 : t * -f.vy * f.maxLife;
        f.text.position.set(f.x, f.y - rise);
        f.text.alpha = f.tx !== null ? 1 : Math.min(1, (1 - t) * 2.5);
      }
    }
  }

  clear() {
    for (const f of this.active) {
      f.text.visible = false;
      this.free.push(f.text);
    }
    this.active.length = 0;
  }
}

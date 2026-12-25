import { Container, Sprite, Texture } from 'pixi.js';
import type { FeltKit } from './felt/FeltKit';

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
  /** White sheet over the whole view; the renderer sizes it on every resize. */
  readonly flash = new Sprite({ texture: Texture.WHITE, label: 'flash' });
  /** Added to every angle: shots are aimed in field space, the camera moves in screen space. */
  fieldRotation = 0;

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
      this.shakeDirX = Math.cos(angle + this.fieldRotation);
      this.shakeDirY = Math.sin(angle + this.fieldRotation);
    }
  }

  /** Instant nudge that springs back (recoil of the camera, opposite to a shot). */
  kick(angle: number, distance: number) {
    if (!this.enabled) return;
    this.kickX -= Math.cos(angle + this.fieldRotation) * distance;
    this.kickY -= Math.sin(angle + this.fieldRotation) * distance;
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

/** A short sign ("-20", "+1", "!") laid out from felt characters. The cream cloth takes the tint. */
export class Label extends Container {
  private readonly letters: Sprite[] = [];

  /** Returns the width of the sign. */
  setText(kit: FeltKit, text: string, tint: number): number {
    const glyphs = [...text].map((char) => kit.glyph(char));
    const width = glyphs.reduce((sum, g) => sum + g.advance, 0);
    let x = -width / 2;
    while (this.letters.length < glyphs.length) this.letters.push(this.addChild(new Sprite({ anchor: 0.5 })));
    this.letters.forEach((sprite, i) => {
      const glyph = glyphs[i];
      sprite.visible = glyph !== undefined;
      if (!glyph) return;
      sprite.texture = glyph.texture;
      sprite.tint = tint;
      sprite.x = x + glyph.advance / 2;
      x += glyph.advance;
    });
    return width;
  }
}

interface Floater {
  label: Label;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  size: number;
  width: number;
  /** Optional destination (score counter): the label flies there after a short hold. */
  target: { x: number; y: number } | null;
}

/** Units per second a damage number climbs. */
const RISE = 55;

/** Pooled damage numbers and "+1" signs. Positions are stage space: text is never turned with the field. */
export class FloatingText {
  readonly container = new Container({ label: 'floaters' });
  private readonly free: Label[] = [];
  private readonly active: Floater[] = [];

  constructor(
    private readonly reducedMotion: boolean,
    private readonly cap = 18,
  ) {}

  spawn(kit: FeltKit, text: string, x: number, y: number, tint: number, options: { size?: number; target?: { x: number; y: number }; life?: number } = {}) {
    let label = this.free.pop();
    if (!label) label = this.active.length >= this.cap ? this.active.shift()!.label : this.container.addChild(new Label());
    const size = options.size ?? 1;
    const width = label.setText(kit, text, tint) * size;
    x = this.freeSpot(x, y, width, size);
    label.visible = true;
    label.position.set(x, y);
    label.rotation = 0;
    label.scale.set(size);
    const life = options.life ?? (options.target ? 1 : 0.8);
    this.active.push({ label, life, maxLife: life, x, y, size, width, target: options.target ?? null });
  }

  /** Signs of the same moment stand side by side, towards the middle of the field, never on top of each other. */
  private freeSpot(x: number, y: number, width: number, size: number) {
    const side = x > 0 ? -1 : 1;
    for (let tries = 0; tries < 4; tries++) {
      const other = this.active.find((f) => f.life > f.maxLife * 0.5 && Math.abs(f.label.y - y) < 26 * size && Math.abs(f.x - x) < (f.width + width) / 2);
      if (!other) break;
      x = other.x + side * ((other.width + width) / 2 + 9 * size);
    }
    return x;
  }

  update(dt: number, beat: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const f = this.active[i]!;
      f.life -= dt;
      if (f.life <= 0) {
        f.label.visible = false;
        this.free.push(f.label);
        this.active.splice(i, 1);
        continue;
      }
      if (this.reducedMotion) continue;
      const t = 1 - f.life / f.maxLife;
      // Pop in (overshoot), then settle; a hand-placed tilt that changes on the 12 fps beat.
      const pop = t < 0.15 ? 1 + 0.6 * Math.sin((t / 0.15) * Math.PI) : 1;
      f.label.rotation = (((beat * 7919 + i * 31) % 7) - 3) * 0.02;
      if (f.target && t > 0.35) {
        const k = (t - 0.35) / 0.65;
        const ease = k * k * k;
        f.label.position.set(f.x + (f.target.x - f.x) * ease, f.y - 24 + (f.target.y - f.y + 24) * ease);
        f.label.scale.set(f.size * (1 - ease * 0.45));
      } else {
        const rise = f.target ? Math.min(1, t / 0.35) * 24 : t * RISE * f.maxLife;
        f.label.position.set(f.x, f.y - rise);
        // Cloth does not fade: the sign shrinks away at the end.
        f.label.scale.set(f.size * pop * (f.target ? 1 : Math.min(1, (1 - t) * 4)));
      }
    }
  }

  clear() {
    for (const f of this.active) {
      f.label.visible = false;
      this.free.push(f.label);
    }
    this.active.length = 0;
  }
}

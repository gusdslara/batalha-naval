import type { ClayKit } from './clay/ClayKit';
import { PRESENT_FPS } from './stage';
import { SIGN_HEIGHT } from './table';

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
  private flashTime = 0;
  /** Where the shake has moved the picture, in world units on screen. */
  readonly offset = { x: 0, y: 0 };

  constructor(private readonly enabled: boolean) {}

  /** Share of white light over the whole picture. */
  get flash() {
    return this.flashLevel;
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
    // Two frames of the film, then a clean cut.
    this.flashTime = 2 / 24;
  }

  /** Returns true while the presentation is frozen. */
  update(dt: number): boolean {
    const frozen = this.freeze > 0;
    this.freeze = Math.max(0, this.freeze - dt);
    this.flashTime -= dt;
    if (this.flashTime <= 0) this.flashLevel = 0;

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
    this.offset.x = sx + this.kickX;
    this.offset.y = sy + this.kickY;
    return frozen;
  }

  reset() {
    this.shakeTime = this.freeze = this.flashLevel = this.kickX = this.kickY = this.shakeStrength = 0;
    this.offset.x = this.offset.y = 0;
  }
}

/** Asked for at every pose: the picture may have moved since the sign was put down. */
type Target = () => { x: number; y: number };

interface Floater {
  text: string;
  tint: number;
  life: number;
  maxLife: number;
  /** Where it was put down, and where it is now. */
  x: number;
  y: number;
  atX: number;
  atY: number;
  tilt: number;
  size: number;
  scale: number;
  width: number;
  /** 1 climbs; -1 sinks, for a sign under a bar that is pinned to the top of the screen. */
  climb: 1 | -1;
  /** Optional destination (score counter): the sign flies there after a short hold. */
  target: Target | null;
}

/** Units per second a damage number climbs. */
const RISE = 55;
const BACKING = 0x2a1a20;

/** Puts a point of the table and a height into scene coordinates (Studio.over). */
type Over = (x: number, z: number, h: number) => { x: number; y: number; z: number; scale: number };

/** A short sign ("-20", "+1", "!") laid out from clay letters, each on a dark one that keeps it readable. */
export function drawSign(kit: ClayKit, over: Over, text: string, x: number, y: number, size: number, tint: number, tilt = 0, hand = 0) {
  const letters = [...text].map((char) => kit.glyph(char));
  let at = -letters.reduce((sum, g) => sum + (g?.advance ?? 0), 0) / 2;
  letters.forEach((letter, i) => {
    if (!letter) return;
    const along = (at + letter.advance / 2) * size;
    at += letter.advance;
    const [px, py] = [x + Math.cos(tilt) * along, y + Math.sin(tilt) * along];
    const back = over(px, py + size, SIGN_HEIGHT);
    letter.pieces.put({ x: back.x, y: back.y, z: back.z, size: size * back.scale, stretch: [1.24, 1, 1.17], turn: tilt, tint: BACKING, hand: hand + i, boil: 0 });
    const front = over(px, py, SIGN_HEIGHT + 6);
    letter.pieces.put({ x: front.x, y: front.y, z: front.z, size: size * front.scale, turn: tilt, tint, glow: 0.1, hand: hand + i * 3, boil: 0.2 });
  });
}

/** Damage numbers and "+1" signs. They stay over the place where they were put down. */
export class FloatingText {
  private readonly active: Floater[] = [];

  constructor(
    private readonly reducedMotion: boolean,
    private readonly cap = 18,
  ) {}

  spawn(kit: ClayKit, text: string, x: number, y: number, tint: number, options: { size?: number; climb?: 1 | -1; /** Middle of the picture. */ middle?: number; target?: Target; life?: number } = {}) {
    if (this.active.length >= this.cap) this.active.shift();
    const size = options.size ?? 1;
    const width = [...text].reduce((sum, char) => sum + (kit.glyph(char)?.advance ?? 14), 0) * size;
    x = this.freeSpot(x, y, width, size, options.middle ?? 0);
    const life = options.life ?? (options.target ? 1 : 0.8);
    this.active.push({ text, tint, life, maxLife: life, x, y, atX: x, atY: y, tilt: 0, size, scale: size, width, climb: options.climb ?? 1, target: options.target ?? null });
  }

  /** Signs of the same moment stand side by side, towards the middle of the picture, never on top of each other. */
  private freeSpot(x: number, y: number, width: number, size: number, middle: number) {
    const side = x > middle ? -1 : 1;
    for (let tries = 0; tries < 4; tries++) {
      const other = this.active.find((f) => f.life > f.maxLife * 0.5 && Math.abs(f.atY - y) < 26 * size && Math.abs(f.x - x) < (f.width + width) / 2);
      if (!other) break;
      x = other.x + side * ((other.width + width) / 2 + 9 * size);
    }
    return x;
  }

  private clock = 0;
  /** Signs are moved by hand too: twelve poses a second. */
  update(dt: number, beat: number) {
    this.clock += dt;
    const poses = Math.floor(this.clock * PRESENT_FPS + 1e-6);
    if (poses < 1) return;
    this.clock -= poses / PRESENT_FPS;
    this.pose(poses / PRESENT_FPS, beat);
  }

  private pose(dt: number, beat: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const f = this.active[i]!;
      f.life -= dt;
      if (f.life <= 0) {
        this.active.splice(i, 1);
        continue;
      }
      if (this.reducedMotion) continue;
      const t = 1 - f.life / f.maxLife;
      // Pop in (overshoot), then settle; a hand-placed tilt that changes on the 12 fps beat.
      const pop = t < 0.2 ? 1.35 : 1;
      f.tilt = (((beat * 7919 + i * 31) % 7) - 3) * 0.02;
      if (f.target && t > 0.35) {
        const k = (t - 0.35) / 0.65;
        const ease = k * k * k;
        const to = f.target();
        f.atX = f.x + (to.x - f.x) * ease;
        f.atY = f.y - 24 + (to.y - f.y + 24) * ease;
        f.scale = f.size * (1 - ease * 0.45);
      } else {
        const rise = f.target ? Math.min(1, t / 0.35) * 24 : t * RISE * f.maxLife;
        f.atX = f.x;
        f.atY = f.y - rise * f.climb;
        // Clay does not fade: the sign shrinks away at the end.
        f.scale = f.size * pop * (f.target ? 1 : Math.min(1, (1 - t) * 4));
      }
    }
  }

  draw(kit: ClayKit, over: Over) {
    this.active.forEach((f, i) => drawSign(kit, over, f.text, f.atX, f.atY, f.scale, f.tint, f.tilt, i * 5));
  }

  clear() {
    this.active.length = 0;
  }
}

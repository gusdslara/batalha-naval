import { isOpenSea, type ArenaPlan } from '../config/arena';
import type { Rect } from '../config/controlLayout';
import type { GameEvent, World } from '../simulation/types';
import { Afloat } from './afloat';
import type { ClayKit } from './clay/ClayKit';
import { FILM_FPS } from './clay/film';
import { uAlive, uTake } from './clay/material';
import type { ClayApp } from './clayHost';
import { SET_REACH } from './clay/Studio';
import { drawCompass } from './compass';
import { seatOf } from '../simulation/crew';
import { CrewView, mountOf } from './crewView';
import { conj, mul, rotate } from './puppet';
import { Feedback } from './feedback';
import { Scenery } from './scenery';
import { FollowCamera, labelScaleFor, placeView, PRESENT_FPS, type Placement } from './stage';
import type { Table } from './table';
import { Wildlife } from './wildlife';

export interface RendererStats {
  ships: number;
  projectiles: number;
  particles: number;
  triangles: number;
  drawCalls: number;
}

export interface RendererOptions {
  reducedMotion: boolean;
  arena: ArenaPlan;
  /** Canvas position (CSS px) of the score counter, asked for at every pose: points fly there. */
  scoreAnchor?: () => { x: number; y: number } | null;
  /** Rope around the sea. Off behind the menu, where no ship has to stop. */
  showLimit?: boolean;
  /** Parts of the canvas (CSS px) under plates and thumbs: signs at the edge keep clear of them. */
  taken?: () => readonly Rect[];
}

/** How the frame is drawn: `paused` only lets the clay breathe, `manual` is the test clock. */
export type RenderMode = 'live' | 'paused' | 'manual';

/** Below the sea: pieces wait here once, so their first real use does not stall on an upload. */
const CELLAR = -400;

/**
 * The animator. Reads the World each frame and never writes to it; puts clay pieces on the table of
 * the Studio. Poses, effects and the sea change 12 times a second and enemies and shots move at the
 * 24 pictures of a film, while the ship under the player's hands, and the camera with it, follow
 * every display frame.
 *
 * The scene uses the units and the axes of the simulation, with height added: x to the right, z down
 * the screen. Who draws what: fleet (ships), afloat (shots, bombs, things to pick up), scenery
 * (islands, rope), wildlife, compass (signs at the edge) and feedback (events turned into clay).
 */
/** From the deck: how far small things are set up, and the tangent of half the lens (with room for the camera's sway). */
const NEAR_SET = 480;
const WIDE = 0.52;

export class BattleRenderer implements Table {
  readonly kit: ClayKit;
  readonly still: boolean;
  beat = 0;
  /** Bars and digits stay readable on small screens. */
  labelScale = 1;
  view = { left: 0, top: 0, right: 1, bottom: 1 };
  private readonly studio;
  private readonly fx: Feedback;
  private readonly afloat = new Afloat();
  private readonly scenery = new Scenery();
  private readonly wildlife = new Wildlife();
  private readonly follower = new FollowCamera();
  /** The crew of a voyage, and the camera that walks the deck with them. */
  readonly crew = new CrewView();
  private alpha = 1;
  private gameWorld: World | null = null;
  private beatClock = 0;
  private filmClock = 0;
  private picture = 0;
  /** True on the display frames that show a new picture of the film. */
  private advanced = true;
  private arena: ArenaPlan;
  private place: Placement = { scale: 1, left: 0, top: 0, width: 1, height: 1 };
  private uploaded = 0;

  constructor(
    private readonly app: ClayApp,
    private readonly options: RendererOptions,
  ) {
    this.studio = app.studio;
    this.kit = app.studio.kit;
    this.still = options.reducedMotion;
    this.arena = options.arena;
    this.fx = new Feedback(this, () => this.scoreTarget(), this.scenery.nudge);
    uAlive.value = this.still ? 0 : 1;
    uTake.value = 0;
    this.kit.onPiece.add(this.onPiece);
    this.setArena(this.arena);
  }

  /** Another arena on the same canvas (the menu plans a new one when the window changes shape). */
  setArena(arena: ArenaPlan) {
    this.arena = arena;
    this.scenery.setArena(arena);
    this.wildlife.setArena(arena);
    this.resize(this.app.screen.width, this.app.screen.height);
  }

  /** With the test clock nothing else would show pieces that arrive late. */
  private readonly onPiece = () => {
    if (this.app.ticker.started) return;
    this.draw();
    this.app.ticker.redraw();
  };

  /** Re-places the scene in a canvas of this size. */
  resize(width: number, height: number) {
    this.place = placeView({ width, height }, this.arena);
    this.labelScale = labelScaleFor(this.place.scale);
    this.lookAt(this.place.left + this.place.width / 2, this.place.top + this.place.height / 2);
    this.studio.frame(this.view);
    if (this.gameWorld) this.aim(this.gameWorld, 1, 0);
    this.draw();
  }

  private lookAt(x: number, y: number) {
    const { width, height } = this.place;
    const [left, top] = [x - width / 2, y - height / 2];
    this.place = { ...this.place, left, top };
    this.view = { left, top, right: left + width, bottom: top + height };
  }

  /** Points the camera at the player's ship; a sea that fits the screen stays where it is. */
  private aim(world: World, alpha: number, dt: number) {
    if (!isOpenSea(this.arena)) return;
    const p = world.player;
    const ship = { x: p.prevX + (p.x - p.prevX) * alpha, y: p.prevY + (p.y - p.prevY) * alpha, heading: p.heading, speed: p.alive ? p.speed : 0 };
    const centre = this.follower.centre(this.arena, this.place, ship, dt);
    this.lookAt(centre.x, centre.y);
    this.studio.look(centre.x, centre.y);
  }

  /* --------------------------------------------------------------- world binding */

  setWorld(world: World | null) {
    this.gameWorld = world;
    this.scenery.clear();
    this.fx.world = world;
    this.fx.clear();
    this.afloat.clear();
    this.crew.clear();
    this.studio.low = 0;
    this.follower.settle();
    if (world) this.aim(world, 1, 0);
  }

  handleEvents(events: readonly GameEvent[]) {
    this.fx.handle(events);
    if (this.gameWorld) this.crew.handle(events, this.gameWorld, this.fx);
    this.afloat.handle(events);
    this.scenery.handle(events);
    if (this.gameWorld) this.wildlife.handle(events, this.gameWorld);
  }

  /** Score counter in field units; the top right corner while nobody says where it is. */
  private scoreTarget() {
    const at = this.options.scoreAnchor?.();
    const { scale, left, top } = this.place;
    return at ? { x: left + at.x / scale, y: top + at.y / scale } : { x: this.view.right - 150 / scale, y: top + 34 / scale };
  }

  /* --------------------------------------------------------------- per frame */

  /**
   * `manual` is the test clock: effects age by the simulated time, but the camera is settled and the
   * stop-motion beat holds still, so screenshots are stable. `paused` freezes everything but the
   * breathing of the clay.
   */
  render(alpha: number, deltaMs: number, mode: RenderMode = 'live') {
    const { fx, studio } = this;
    const dt = (mode === 'manual' ? deltaMs : Math.min(deltaMs, 100)) / 1000;
    if (mode === 'manual') {
      fx.camera.reset();
      fx.flush();
      this.follower.settle();
    }
    let frozen = false;
    if (mode !== 'paused') {
      // A hit holds the picture for a moment over the table. A lens on deck never stops: the rules do not wait, and the world would jump when it let go.
      frozen = mode === 'live' && fx.camera.update(dt) && this.crew.low <= 0;
      fx.floaters.update(dt, this.beat);
    }
    // Pause: the lamp goes down in three poses, and comes back at once.
    const { hold } = studio.film;
    hold.value = mode !== 'paused' ? 0 : Math.min(1, hold.value + (this.still ? 1 : dt * 4));
    studio.film.flash.value = fx.camera.flash;
    if (!frozen) {
      if (mode !== 'paused') {
        fx.update(dt);
        this.scenery.update(dt);
      }
      const onBeat = this.runFilm(dt, mode);
      const { gameWorld: world } = this;
      const live = onBeat && mode === 'live';
      if (live) this.wildlife.step(world, this, fx);
      if (world) {
        const moved = mode === 'paused' ? 0 : dt;
        const filmed = this.advanced || this.still;
        this.aim(world, alpha, moved);
        const onDeck = this.crew.low > 0;
        fx.fleet.follow(world, alpha, moved, filmed, live, this.crew.low);
        this.alpha = alpha;
        // The crew takes a new pose with the clay; under the test clock, with every advance.
        this.crew.follow(world, alpha, moved, mode === 'manual' ? dt > 0 : onBeat, fx.fleet.lie);
        studio.low = this.crew.low;
        studio.shot = this.crew.shot;
        this.afloat.follow(world, alpha, moved, filmed || onDeck || this.crew.low > 0);
        if (live) {
          fx.fleet.leaveTraces(world, this);
          this.afloat.leaveTraces(world, this, fx);
          this.scenery.leaveTraces(world, this, fx);
        }
      }
    }
    // The table is knocked between two pictures of the film, never during one.
    if (this.crew.low > 0 && mode === 'live') {
      // On deck the knock is a push, not a cut: the lens gives and comes back.
      const k = 1 - Math.exp(-dt * 10);
      this.knock = { x: this.knock.x + (fx.camera.offset.x * 0.25 - this.knock.x) * k, y: this.knock.y + (fx.camera.offset.y * 0.25 - this.knock.y) * k };
    } else if (this.advanced || mode === 'manual') this.knock = { ...fx.camera.offset };
    studio.shake(this.knock.x, this.knock.y);
    this.draw();
  }
  private knock = { x: 0, y: 0 };

  /** Turns the crank. True when the clay takes a new pose. */
  private runFilm(dt: number, mode: RenderMode) {
    this.advanced = true;
    if (mode === 'manual') return false;
    this.filmClock += dt;
    this.advanced = this.filmClock >= 1 / FILM_FPS;
    if (this.advanced) {
      this.filmClock %= 1 / FILM_FPS;
      this.picture += 1;
    }
    this.beatClock += dt;
    const onBeat = this.beatClock >= 1 / PRESENT_FPS;
    if (onBeat) {
      this.beatClock %= 1 / PRESENT_FPS;
      this.beat += 1;
      if (!this.still) uTake.value = this.beat % 64;
    }
    if (this.advanced && !this.still) this.studio.film.expose(this.beat, this.picture, this.app.screen.height);
    return onBeat;
  }

  /** Puts every piece on the table for this frame. */
  private draw() {
    const { kit, fx, gameWorld: world } = this;
    kit.begin();
    this.scenery.draw(world, this, this.options.showLimit !== false);
    this.wildlife.draw(this);
    if (world) {
      fx.fleet.bars = !this.crew.directed;
      fx.fleet.draw(world, this);
      this.crew.draw(world, this, this.alpha, (id) => {
        const berth = fx.fleet.berth(id);
        return berth ? mountOf(berth) : null;
      });
      this.crew.drawSky(this);
      this.afloat.draw(world, this);
      fx.fleet.drawAims(world, this);
      if (!this.low) drawCompass(world, this, this.place.scale, this.options.taken?.() ?? []);
    }
    fx.foam.draw(this);
    fx.bits.draw(this);
    fx.floaters.draw(kit, this.over);
    this.warmUp();
    kit.end();
  }

  /** Sends new models to the GPU before a match needs them. */
  private warmUp() {
    const { all } = this.kit;
    if (all.length === this.uploaded) return;
    this.uploaded = all.length;
    for (const pieces of all) pieces.put({ x: 0, y: CELLAR, z: 0, size: 0.01 });
  }

  /* --------------------------------------------------------------- queries */

  readonly over = (x: number, z: number, h: number) => this.studio.over(x, z, h);

  get low() {
    return this.studio.low > 0.5;
  }

  readonly lensTo = (x: number, z: number, h: number) => {
    const { eye } = this.studio;
    return this.low ? Math.hypot(x - eye.x, h - eye.y, z - eye.z) : Infinity;
  };

  readonly shows = (x: number, y: number, reach: number) => {
    const { left, right, top, bottom } = this.view;
    const above = x > left - reach && x < right + reach && y > top - reach && y < bottom + reach;
    const { low, eye, gaze } = this.studio;
    if (low <= 0) return above;
    // From the deck: everything between the camera and the backdrop, and nothing behind its back.
    const [dx, dz] = [x - eye.x, y - eye.z];
    const flat = Math.hypot(gaze.x, gaze.z) || 1;
    const ahead = (dx * gaze.x + dz * gaze.z) / flat;
    const aside = Math.abs(dx * gaze.z - dz * gaze.x) / flat;
    // Small things are set up only near the lens; islands stand as far as the backdrop. Nothing beside the picture is modelled.
    const far = reach >= 150 ? SET_REACH - 70 + reach : NEAR_SET + reach * 2;
    const before = dx * dx + dz * dz < far * far && ahead > -reach - 90 && aside < (ahead + 90) * this.studio.aspect * WIDE + reach + 60;
    return low >= 1 ? before : before || above;
  };

  get placement(): Readonly<Placement> {
    return this.place;
  }

  /** Converts arena units to a canvas-space point. */
  toScreen(x: number, y: number) {
    const { scale, left, top } = this.place;
    return { x: (x - left) * scale, y: (y - top) * scale };
  }

  /**
   * For the tests of smooth motion: the lens, and the deck and the pirate under the player's hands as
   * the lens sees them (position in its own frame, turn against it).
   */
  probe() {
    const lens = this.studio.lens3();
    const world = this.gameWorld;
    const seat = world?.crew ? seatOf(world.crew) : null;
    const berth = this.fx.fleet.berth(seat?.ship || world?.player.id || 0);
    const deck = berth ? mountOf(berth) : null;
    const seen = (p: readonly [number, number, number]) => rotate(conj(lens.q), [p[0] - lens.p[0], p[1] - lens.p[1], p[2] - lens.p[2]]);
    return {
      eye: lens.p,
      turn: lens.q,
      deck: deck ? { ship: seat?.ship || world?.player.id || 0, at: seen(deck.p), turn: mul(conj(lens.q), deck.q) } : null,
      pirate: seat ? seen(this.crew.seatAt) : null,
      low: this.crew.low,
      /** Every other ship on the table, on the sea chart. */
      ships: world ? world.enemies.flatMap((e) => { const b = this.fx.fleet.berth(e.id); return b ? [{ id: e.id, x: b.x, z: b.z, turn: b.turn }] : []; }) : [],
    };
  }

  stats(): RendererStats {
    return { ships: this.fx.fleet.count, projectiles: this.afloat.count, particles: this.fx.bits.count + this.fx.foam.count, ...this.kit.census() };
  }

  destroy() {
    this.kit.onPiece.delete(this.onPiece);
    this.setWorld(null); // gives back what was broken, too
    this.studio.film.flash.value = 0;
    this.kit.begin();
    this.kit.end();
  }
}

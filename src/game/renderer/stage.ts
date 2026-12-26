import { CAMERA, frameCamera, isOpenSea, planView } from '../config/arena';

/** Stop-motion beat: visuals are presented at 12 fps ("on twos") while the simulation runs at a fixed 60 Hz. */
export const PRESENT_FPS = 12;

interface Size {
  width: number;
  height: number;
}
interface Point {
  x: number;
  y: number;
}

/** What the canvas shows of the sea, in field (simulation) units. The scene uses the same units, with height added. */
export interface Placement {
  /** CSS pixels per unit. */
  scale: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Places the picture. A small sea is shown whole, in the middle of the screen; of an open one every
 * screen shows the same amount of water around `centre`.
 */
export function placeView(screen: Size, arena: Size, centre: Point = { x: arena.width / 2, y: arena.height / 2 }): Placement {
  const scale = isOpenSea(arena) ? planView(screen).scale : Math.min(screen.width / arena.width, screen.height / arena.height);
  const [width, height] = [screen.width / scale, screen.height / scale];
  return { scale, left: centre.x - width / 2, top: centre.y - height / 2, width, height };
}

/** Seconds the view takes to swing ahead of a ship that has turned. */
const LEAD_EASE = 0.45;

/**
 * Camera of a sea that no screen shows whole. It is bolted to the ship, so the hull never swims on the
 * screen; only the look ahead of the bow swings round slowly.
 */
export class FollowCamera {
  private lead: Point | null = null;

  /** The next picture is taken from the right place at once. */
  settle() {
    this.lead = null;
  }

  /** Middle of the view. `dt` 0 keeps the camera where it is looking. */
  centre(arena: Size, view: Size, ship: Point & { heading: number; speed: number }, dt: number): Point {
    const far = Math.min(CAMERA.leadMax, Math.max(0, ship.speed) * CAMERA.leadSec);
    const [x, y] = [Math.cos(ship.heading) * far, Math.sin(ship.heading) * far];
    const k = 1 - Math.exp(-dt / LEAD_EASE);
    const lead = (this.lead = this.lead ? { x: this.lead.x + (x - this.lead.x) * k, y: this.lead.y + (y - this.lead.y) * k } : { x, y });
    return frameCamera(arena, view, { x: ship.x + lead.x, y: ship.y + lead.y, heading: 0, speed: 0 });
  }
}

/** Bars and digits grow as the world shrinks, up to half as large again, so phones can read them. */
export const labelScaleFor = (scale: number) => Math.min(1.5, Math.max(1, 0.7 / scale));

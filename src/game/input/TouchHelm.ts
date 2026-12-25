/**
 * Direction stick: the ship turns towards the direction the finger points at on SCREEN and sails.
 * Pure state machine without DOM or framework: one finger owns the stick until it lifts.
 */
export interface HelmView {
  held: boolean;
  /** Knob offset from the centre, in CSS px. */
  knobX: number;
  knobY: number;
  /** Screen angle in radians (0 = right, clockwise, -PI/2 = up); null inside the dead zone. */
  angle: number | null;
  /** False on a short pull: the ship only turns. */
  thrust: boolean;
}

export const HELM_IDLE: Readonly<HelmView> = Object.freeze({ held: false, knobX: 0, knobY: 0, angle: null, thrust: false });

const DEAD_ZONE = 0.18;
/** Share of the knob travel from which the ship also sails. */
const SAIL_FROM = 0.45;
/** Knob travel as a share of the stick size. */
const TRAVEL = 0.36;

export interface StickBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export class TouchHelm {
  private owner: number | null = null;

  constructor(
    private readonly order: (angle: number | null, thrust: boolean) => void,
    private readonly show: (view: HelmView) => void,
  ) {}

  /** Returns false when another finger already holds the stick. */
  down(pointerId: number, x: number, y: number, box: StickBox): boolean {
    if (this.owner !== null) return false;
    this.owner = pointerId;
    this.point(x, y, box);
    return true;
  }

  move(pointerId: number, x: number, y: number, box: StickBox) {
    if (this.owner === pointerId) this.point(x, y, box);
  }

  up(pointerId: number) {
    if (this.owner === pointerId) this.release();
  }

  /** Lets go whoever holds it. Does nothing when idle, so it is safe to call on every phase change. */
  release() {
    if (this.owner === null) return;
    this.owner = null;
    this.order(null, false);
    this.show(HELM_IDLE);
  }

  private point(x: number, y: number, box: StickBox) {
    const travel = Math.max(24, box.width * TRAVEL);
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    const pull = Math.min(1, distance / travel);
    const knob = distance > travel ? travel / distance : 1;
    const angle = pull < DEAD_ZONE ? null : Math.atan2(dy, dx);
    const thrust = pull >= SAIL_FROM;
    this.order(angle, thrust);
    this.show({ held: true, knobX: dx * knob, knobY: dy * knob, angle, thrust });
  }
}

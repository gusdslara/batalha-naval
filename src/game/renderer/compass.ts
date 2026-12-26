import type { Rect } from '../config/controlLayout';
import type { SmallName } from './clay/models';
import type { World } from '../simulation/types';
import { CLAY } from './palette';
import { clamp, SIGN_HEIGHT, type Table } from './table';

/** Something worth a sign at the edge of the picture while it is out of sight. */
interface Beacon {
  x: number;
  y: number;
  symbol: SmallName;
  size: number;
  /** Colour of the plate. */
  dye: number;
  /** Danger beats in two poses. */
  urgent: boolean;
}

const MOST = 5;
/** Room between a sign and the edge of the picture, CSS px. */
const EDGE = 34;
/** A port calls when the hull is below this share. */
const HURT = 0.5;
const VOLCANO_NEAR = 900;

/** What the player should know about beyond the edge, most pressing first. */
export function beacons(world: World): Beacon[] {
  const { player, director } = world;
  const list: Beacon[] = [];
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - player.x, p.y - player.y);
  const danger = (at: { x: number; y: number }, big: boolean): Beacon => ({ x: at.x, y: at.y, symbol: 'skull', size: big ? 1.1 : 0.85, dye: big ? CLAY.red : 0x7a4a94, urgent: big });
  for (const enemy of world.enemies) if (enemy.alive && (enemy.kind === 'galleon' || enemy.elite)) list.push(danger(enemy, enemy.kind === 'galleon'));
  for (const coming of director.pending) if (coming.warned) list.push(danger(coming, coming.kind === 'galleon'));
  for (const site of world.sites) if (site.kind === 'volcano' && site.active && far(site) < VOLCANO_NEAR) list.push({ x: site.x, y: site.y, symbol: 'flame', size: 1.1, dye: 0x4a3436, urgent: true });
  if (player.hp / player.maxHp < HURT) {
    const port = nearest(world.sites.filter((s) => s.kind === 'port' && s.stock > 0), far);
    const at = port && (world.config.arena.islands[port.island]?.harbour ?? port);
    if (at) list.push({ x: at.x, y: at.y, symbol: 'anchor', size: 1, dye: 0x3f9a5a, urgent: false });
  }
  const chest = nearest(world.pickups.filter((p) => p.kind === 'chest'), far);
  if (chest) list.push({ x: chest.x, y: chest.y, symbol: 'coin', size: 1.2, dye: 0x8a4f2a, urgent: false });
  return list.slice(0, MOST);
}

function nearest<T>(list: readonly T[], far: (item: T) => number): T | null {
  return list.reduce<T | null>((best, item) => (best === null || far(item) < far(best) ? item : best), null);
}

/** Signs at the edge of the picture. `taken` are the parts of the screen that plates and thumbs cover, in CSS px. */
export function drawCompass(world: World, table: Table, scale: number, taken: readonly Rect[]) {
  if (!world.player.alive || world.phase === 'ended') return;
  const { kit, view, beat, still, over } = table;
  const middle = { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
  const s = Math.min(1.15, 0.85 / scale);
  const room = EDGE / scale;
  const [halfX, halfY] = [(view.right - view.left) / 2 - room, (view.bottom - view.top) / 2 - room];
  const placed: Array<{ x: number; y: number }> = [];
  for (const beacon of beacons(world)) {
    const [dx, dy] = [beacon.x - middle.x, beacon.y - middle.y];
    if (Math.abs(dx) < halfX + room * 0.6 && Math.abs(dy) < halfY + room * 0.6) continue; // in the picture
    const k = Math.min(halfX / Math.abs(dx || 1), halfY / Math.abs(dy || 1));
    const at = clear({ x: middle.x + dx * k, y: middle.y + dy * k }, middle, table, scale, room, taken, placed);
    placed.push(at);
    const angle = Math.atan2(beacon.y - at.y, beacon.x - at.x);
    const beats = beacon.urgent && !still && beat % 4 < 2 ? 1.14 : 1;
    const put = (piece: SmallName, x: number, y: number, h: number, size: number, more: { tint?: number; turn?: number; glow?: number } = {}) => {
      const p = over(x, y, SIGN_HEIGHT + h);
      kit.piece(piece)?.put({ x: p.x, y: p.y, z: p.z, size: size * s * beats * p.scale, boil: 0.2, hand: placed.length * 3, ...more });
    };
    put('arrow', at.x + Math.cos(angle) * 20 * s * beats, at.y + Math.sin(angle) * 20 * s * beats, 0, 1, { tint: beacon.dye, turn: angle, glow: 0.1 });
    put('sign', at.x, at.y, 2, 1, { tint: beacon.dye, glow: 0.1 });
    put(beacon.symbol, at.x, at.y, 7, beacon.size, { glow: 0.18 });
  }
}

/** Slides a sign along towards the middle until no plate, thumb or other sign lies on it. */
function clear(at: { x: number; y: number }, middle: { x: number; y: number }, { view }: Table, scale: number, room: number, taken: readonly Rect[], placed: ReadonlyArray<{ x: number; y: number }>) {
  let { x, y } = at;
  for (const r of taken) {
    const [left, right, top, bottom] = [view.left + r.x / scale - room, view.left + (r.x + r.width) / scale + room, view.top + r.y / scale - room, view.top + (r.y + r.height) / scale + room];
    if (x <= left || x >= right || y <= top || y >= bottom) continue;
    y = y < middle.y ? bottom : top;
  }
  for (const p of placed) if (Math.hypot(p.x - x, p.y - y) < room * 1.5) {
    if (Math.abs(x - middle.x) / (view.right - view.left) > Math.abs(y - middle.y) / (view.bottom - view.top)) y += (y < middle.y ? 1 : -1) * room * 1.6;
    else x += (x < middle.x ? 1 : -1) * room * 1.6;
  }
  return { x: clamp(x, view.left + room, view.right - room), y: clamp(y, view.top + room, view.bottom - room) };
}

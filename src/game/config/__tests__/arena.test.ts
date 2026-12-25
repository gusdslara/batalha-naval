import { describe, expect, test } from 'bun:test';
import { DEFAULT_SETTINGS } from '../settings';
import { roundedRectSdf } from '../../simulation/collision';
import { EMPTY_INPUT } from '../../simulation/types';
import { createWorld, drainEvents, stepWorld } from '../../simulation/world';
import { ARENA_AREA, ASPECT_MAX, ASPECT_MIN, LANE_CLEARANCE, planArena } from '../arena';
import { controlVars, layoutControls, uiScale, type Rect, type ViewportInfo } from '../controlLayout';
import { createMatchConfig, DEFAULT_GAMEPLAY } from '../gameplay';
import { VIEWPORTS } from './viewports';

/** Distance between two rectangles; negative when they overlap. */
const gapBetween = (a: Rect, b: Rect) => {
  const dx = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width));
  const dy = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height));
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
};
const HULL = DEFAULT_GAMEPLAY.player.radius;

/** HUD and control rectangles in arena units. */
function zonesInArena(view: ViewportInfo): Rect[] {
  const plan = planArena(view);
  const { hudLeft, hudRight, stick, guns } = layoutControls(view);
  const scale = Math.min(view.width / plan.width, view.height / plan.height);
  const ox = (view.width - plan.width * scale) / 2;
  const oy = (view.height - plan.height * scale) / 2;
  return [hudLeft, hudRight, stick, guns].filter((r) => r !== null).map((r) => ({ x: (r.x - ox) / scale, y: (r.y - oy) / scale, width: r.width / scale, height: r.height / scale }));
}

test('1280x720 without touch is the classic arena', () => {
  const plan = planArena({ width: 1280, height: 720, insets: { top: 0, right: 0, bottom: 0, left: 0 }, touch: false });
  const { arena, player } = DEFAULT_GAMEPLAY;
  expect({ width: plan.width, height: plan.height, margin: plan.margin }).toEqual({ width: arena.width, height: arena.height, margin: arena.margin });
  expect([...plan.islands].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...arena.islands].sort((a, b) => a.id.localeCompare(b.id)));
  expect(plan.playerSpawn).toEqual(player.spawn);
});

describe.each(VIEWPORTS.map(([name, view]) => ({ name, view })))('$name', ({ view }) => {
  const plan = planArena(view);
  const { safe } = layoutControls(view);

  test('constant area, and the shape of the whole screen, notch or not', () => {
    expect(Math.abs(plan.width * plan.height - ARENA_AREA) / ARENA_AREA).toBeLessThan(0.002);
    const aspect = view.width / view.height;
    if (aspect >= ASPECT_MIN && aspect <= ASPECT_MAX) {
      // Filling: ships can sail to within two pixels of every edge, so no rope is needed.
      const scale = Math.min(view.width / plan.width, view.height / plan.height);
      expect(view.width - plan.width * scale).toBeLessThan(4);
      expect(view.height - plan.height * scale).toBeLessThan(4);
    }
  });

  test('ships fit around and between the islands', () => {
    for (const a of plan.islands) {
      expect(Math.min(a.x, a.y, plan.width - a.x - a.width, plan.height - a.y - a.height)).toBeGreaterThanOrEqual(60);
      for (const b of plan.islands) if (a !== b) expect(gapBetween(a, b)).toBeGreaterThanOrEqual(88);
    }
  });

  test('islands stay clear of the HUD and the controls', () => {
    for (const zone of zonesInArena(view)) for (const island of plan.islands) expect(gapBetween(island, zone)).toBeGreaterThanOrEqual(0);
  });

  test('the player starts in open water with a free lane to the north', () => {
    const { x, y, heading } = plan.playerSpawn;
    expect(heading).toBe(-Math.PI / 2);
    for (const island of plan.islands) {
      expect(roundedRectSdf(x, y, island).d).toBeGreaterThanOrEqual(110);
      const beside = island.x > x ? island.x - x : x - (island.x + island.width);
      if (island.y < y + HULL) expect(beside - HULL).toBeGreaterThanOrEqual(LANE_CLEARANCE);
    }
  });

  test('sailing straight ahead reaches the northern edge without touching anything', () => {
    const world = createWorld(createMatchConfig(DEFAULT_SETTINGS, { arena: plan }), 1);
    world.nextSpawnTick = Infinity;
    for (let i = 0; i < 60 * 14; i++) stepWorld(world, { ...EMPTY_INPUT, forward: true });
    expect(world.player.x).toBeCloseTo(plan.playerSpawn.x, 3);
    expect(world.player.y).toBeCloseTo(plan.margin + HULL, 0);
  });

  test('touch targets are large enough and never overlap', () => {
    const c = layoutControls(view);
    expect(Math.min(c.side, c.bow, c.stickSize)).toBeGreaterThanOrEqual(safe.width < 320 ? 44 : 48);
    expect(gapBetween(c.hudLeft, c.hudRight)).toBeGreaterThanOrEqual(0);
    expect(c.stick === null).toBe(!view.touch);
    expect(c.weapons === null).toBe(view.touch);
    const rects = [c.hudLeft, c.hudRight, c.stick, c.guns, c.weapons].filter((r) => r !== null);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(safe.x);
      expect(r.y).toBeGreaterThanOrEqual(safe.y);
      expect(r.x + r.width).toBeLessThanOrEqual(safe.x + safe.width);
      expect(r.y + r.height).toBeLessThanOrEqual(safe.y + safe.height);
    }
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(gapBetween(a, b)).toBeGreaterThanOrEqual(0)));
  });
});

test('the controls never overlap on any touch screen from 256 px up', () => {
  for (let width = 256; width <= 420; width++) {
    for (const height of [480, 653, 900]) {
      const c = layoutControls({ width, height, insets: { top: 0, right: 0, bottom: 0, left: 0 }, touch: true });
      expect(gapBetween(c.stick!, c.guns!)).toBeGreaterThanOrEqual(0);
      expect(gapBetween(c.hudLeft, c.hudRight)).toBeGreaterThanOrEqual(0);
      expect(c.side).toBeGreaterThanOrEqual(44);
    }
  }
});

test('plates and menus grow with large windows, never under fingers', () => {
  expect([uiScale(1280, 720, false), uiScale(1440, 810, false), uiScale(1920, 1080, false), uiScale(3440, 1440, false), uiScale(5120, 2880, false)]).toEqual([1, 1, 1.33, 1.78, 1.8]);
  expect(uiScale(2732, 2048, true)).toBe(1);
});

test('the CSS variables carry the same sizes in pixels', () => {
  const c = layoutControls(VIEWPORTS.find(([name]) => name === 'touch 360x640')![1]);
  expect(controlVars(c)).toEqual({ '--ctl-pad': '14px', '--ctl-gap': '7px', '--ctl-side': '52px', '--ctl-bow': '60px', '--ctl-stick': '108px' });
});

test('a match copies the plan and leaves the defaults alone', () => {
  const plan = planArena(VIEWPORTS.find(([name]) => name === 'touch 390x844')![1]);
  const config = createMatchConfig(DEFAULT_SETTINGS, { arena: plan });
  expect(config.arena).toEqual({ width: plan.width, height: plan.height, margin: plan.margin, islands: plan.islands });
  expect(config.player.spawn).toEqual(plan.playerSpawn);
  expect(createMatchConfig(DEFAULT_SETTINGS).arena.width).toBe(1280);
});

test('enemies arrive on time and far enough away in the narrowest arenas', () => {
  const views = VIEWPORTS.filter(([name]) => ['touch 344x882', 'touch 320x568', 'notch 390x844', 'desktop 5120x1440'].includes(name));
  expect(views).toHaveLength(4);
  for (const [, view] of views) {
    const config = createMatchConfig(DEFAULT_SETTINGS, { arena: planArena(view), playerMaxHp: 100000 });
    for (let seed = 1; seed <= 50; seed++) {
      const world = createWorld(config, seed);
      let due = world.nextSpawnTick;
      let spawns = 0;
      while (spawns < 5) {
        stepWorld(world, EMPTY_INPUT);
        for (const e of drainEvents(world)) {
          if (e.type !== 'spawned') continue;
          expect(Math.hypot(e.x - world.player.x, e.y - world.player.y)).toBeGreaterThanOrEqual(config.spawn.minDistanceFromPlayer);
          expect(world.tick - due).toBeLessThanOrEqual(60);
          due = world.nextSpawnTick;
          spawns += 1;
        }
      }
    }
  }
});

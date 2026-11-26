import { expect, type CDPSession, type Page } from '@playwright/test';
import { decide, type BotKeys } from './bot';

export type ScenarioId =
  | 'success' | 'empty' | 'slow' | 'out-of-order' | 'timeout' | 'network-error' | 'server-error'
  | 'bad-request' | 'ranking-fail' | 'history-fail' | 'timeout-after-save' | 'offline-on-submit';

export interface Setup {
  seed?: number;
  sessionTimeSec?: number;
  spawnIntervalSec?: number;
  scenario?: ScenarioId;
  playerName?: string;
}

type GameState = NonNullable<ReturnType<NonNullable<Window['__PIRATE_BATTLE_TEST__']>['getState']>>;

/**
 * Each test runs in a fresh browser context (isolated storage + service worker). Options and the
 * network scenario are written to localStorage before the app boots, exactly as a returning player.
 */
export async function openApp(page: Page, setup: Setup = {}) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    if (s.sessionTimeSec || s.spawnIntervalSec) {
      localStorage.setItem('pirate-battle:settings:v1', JSON.stringify({ sessionTimeSec: s.sessionTimeSec ?? 120, spawnIntervalSec: s.spawnIntervalSec ?? 3 }));
    }
    if (s.scenario) localStorage.setItem('pirate-battle:network-lab:v1', JSON.stringify({ scenario: s.scenario, seed: 7 }));
    if (s.playerName) localStorage.setItem('pirate-battle:player:v1', JSON.stringify({ playerId: 'e2e-player', playerName: s.playerName }));
  }, setup);
  await page.goto(`/?testMode=1&manualClock=1&seed=${setup.seed ?? 1}`);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
}

export async function startMatch(page: Page) {
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
  // From here on, time only moves when the test advances it.
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
}

export const state = (page: Page): Promise<GameState> => page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.getState()!);

export const advance = (page: Page, ms: number) => page.evaluate((m) => window.__PIRATE_BATTLE_TEST__!.advance(m), ms);

/** Recent simulation events (same shape as GameEvent in src/game/simulation/types.ts). */
export interface ObservedEvent {
  type: string;
  kind?: string;
  shipId?: number;
  weapon?: string;
  x: number;
  y: number;
  range?: number;
  byPlayer?: boolean;
  damage?: number;
}

export const events = (page: Page) => page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.events() as ObservedEvent[]);

/** Touch button that mirrors each keyboard control (labels from src/game/input/bindings.ts). */
const TOUCH_BUTTON: Record<string, string> = {
  KeyW: 'Sail forward',
  KeyA: 'Turn to port (left)',
  KeyD: 'Turn to starboard (right)',
  Space: 'Fire bow cannon',
  KeyQ: 'Fire port broadside',
  KeyE: 'Fire starboard broadside',
};

interface TouchState {
  cdp: CDPSession;
  points: Map<string, { x: number; y: number; id: number }>;
  nextId: number;
}
const touchStates = new WeakMap<Page, TouchState>();

async function touchState(page: Page): Promise<TouchState | null> {
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (!coarse) return null;
  let t = touchStates.get(page);
  if (!t) {
    t = { cdp: await page.context().newCDPSession(page), points: new Map(), nextId: 1 };
    touchStates.set(page, t);
  }
  return t;
}

const touchPoints = (t: TouchState) => [...t.points.values()].map((p) => ({ x: p.x, y: p.y, id: p.id }));

/**
 * Presses a control the way the current device would: a real key on desktop, a real finger on the
 * on-screen button on touch devices (CDP touch events → pointer events, multi-touch capable).
 */
export async function press(page: Page, key: string) {
  const t = await touchState(page);
  if (!t) return page.keyboard.down(key);
  if (t.points.has(key)) return;
  const box = await page.getByRole('button', { name: TOUCH_BUTTON[key]!, exact: true }).boundingBox();
  if (!box) throw new Error(`Touch control for ${key} is not visible`);
  t.points.set(key, { x: box.x + box.width / 2, y: box.y + box.height / 2, id: t.nextId++ });
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoints(t) });
}

export async function release(page: Page, key: string) {
  const t = await touchState(page);
  if (!t) return page.keyboard.up(key);
  if (!t.points.delete(key)) return;
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: touchPoints(t) });
}

/** Holds controls while simulated time advances. */
export async function hold(page: Page, key: string | string[], ms: number) {
  const keys = Array.isArray(key) ? key : [key];
  for (const k of keys) await press(page, k);
  await advance(page, ms);
  for (const k of keys) await release(page, k);
}

/** Opens the pause dialog with the device's own affordance (P key or the HUD button). */
export async function pauseGame(page: Page) {
  const t = await touchState(page);
  if (t) await page.getByRole('button', { name: 'Pause game' }).tap();
  else await page.keyboard.press('KeyP');
}

/** Presses a key for exactly one simulation step. */
export async function tap(page: Page, key: string) {
  await hold(page, key, 1000 / 60);
}

const KEY_FOR: Record<keyof BotKeys, string> = {
  forward: 'KeyW', turnLeft: 'KeyA', turnRight: 'KeyD', fireFront: 'Space', fireLeft: 'KeyQ', fireRight: 'KeyE',
};

/** Plays with the bot policy through real key presses until `until` returns true or the match ends. */
export const BOT_DECISION_MS = 100;

export async function playWithBot(page: Page, maxMs: number, until?: (s: GameState) => boolean) {
  const held = new Set<string>();
  let elapsed = 0;
  let s = await state(page);
  while (elapsed < maxMs && s.phase === 'running' && !(until?.(s) ?? false)) {
    const keys = decide(s.player, s.enemies);
    for (const [control, key] of Object.entries(KEY_FOR) as Array<[keyof BotKeys, string]>) {
      if (keys[control] && !held.has(key)) {
        await press(page, key);
        held.add(key);
      } else if (!keys[control] && held.has(key)) {
        await release(page, key);
        held.delete(key);
      }
    }
    s = (await page.evaluate((ms) => window.__PIRATE_BATTLE_TEST__!.advanceAndGet(ms)!, BOT_DECISION_MS)) as GameState;
    elapsed += BOT_DECISION_MS;
  }
  for (const key of held) await release(page, key);
  return s;
}

/** Turns with A/D until the bow points at (x, y). */
export async function aimAt(page: Page, x: number, y: number, tolerance = 0.05) {
  for (let i = 0; i < 200; i++) {
    const s = await state(page);
    let diff = Math.atan2(y - s.player.y, x - s.player.x) - s.player.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) <= tolerance) return;
    await hold(page, diff > 0 ? 'KeyD' : 'KeyA', Math.min(100, Math.max(1000 / 60, Math.abs(diff) * 300)));
  }
  throw new Error('Could not aim');
}

/** Signed distance to a rounded-rect island (same maths as the simulation). */
export function islandDistance(px: number, py: number, r: { x: number; y: number; width: number; height: number; cornerRadius: number }) {
  const hw = r.width / 2 - r.cornerRadius;
  const hh = r.height / 2 - r.cornerRadius;
  const qx = Math.abs(px - (r.x + r.width / 2)) - hw;
  const qy = Math.abs(py - (r.y + r.height / 2)) - hh;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r.cornerRadius;
}

/** Ends a match quickly by letting enemies sink an idle player (60 s session, 1 s spawns). */
export async function sinkIdle(page: Page) {
  for (let i = 0; i < 60; i++) {
    const s = await state(page);
    if (s.phase !== 'running') return s;
    await advance(page, 1000);
  }
  return state(page);
}

export async function waitForResult(page: Page) {
  // The end banner follows the session clock: with the manual test clock, let it elapse explicitly.
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__?.advance(2000)).catch(() => undefined);
  await expect(page.getByRole('heading', { name: /time up!|ship sunk!/i })).toBeVisible({ timeout: 10_000 });
}

export function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

import { expect, type CDPSession, type Page } from '@playwright/test';
import type { IslandConfig } from '../../src/game/config/gameplay';
import { shoreDistance } from '../../src/game/simulation/collision';
import { decide, wrap, type BotKeys } from './bot';

export type ScenarioId =
  | 'success' | 'empty' | 'slow' | 'out-of-order' | 'timeout' | 'network-error' | 'server-error'
  | 'bad-request' | 'ranking-fail' | 'history-fail' | 'timeout-after-save' | 'offline-on-submit';

export interface Setup {
  seed?: number;
  sessionTimeSec?: number;
  spawnIntervalSec?: number;
  scenario?: ScenarioId;
  playerName?: string;
  /** More of the address, such as `renderer=webgl`. */
  query?: string;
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
  await page.goto(`/?testMode=1&manualClock=1&seed=${setup.seed ?? 1}${setup.query ? `&${setup.query}` : ''}`);
  await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
}

export async function startMatch(page: Page) {
  const play = page.getByRole('button', { name: 'Quick Battle' });
  await ((await isTouch(page)) ? play.tap() : play.click()); // a click is a mouse: it would hide the touch controls
  await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
  // From here on, time only moves when the test advances it.
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
}

export const state = (page: Page): Promise<GameState> => page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.getState()!);

export const advance = (page: Page, ms: number) => page.evaluate((m) => window.__PIRATE_BATTLE_TEST__!.advance(m), ms);

/** Recent simulation events (same shape as GameEvent in src/game/simulation/types.ts). */
export interface ObservedEvent {
  type: string;
  /** Of a pirate: what it did. */
  what?: string;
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

/** On-screen cannons, by the key that does the same (labels from src/i18n/translations.ts). */
const CANNON: Record<string, string> = {
  Space: 'Fire bow cannon',
  KeyQ: 'Fire port broadside',
  KeyE: 'Fire starboard broadside',
  ShiftLeft: 'Dash',
};
const HELM_KEYS = new Set(['KeyW', 'KeyA', 'KeyD']);
/** Pull of the stick, as a share of its travel: a short pull only turns, a long one also sails (input/TouchHelm.ts). */
const TURN_ONLY = 0.32;
const FULL_SAIL = 1;

interface TouchState {
  cdp: CDPSession;
  fingers: Map<string, { x: number; y: number; id: number }>;
  helmKeys: Set<string>;
}
const touchStates = new WeakMap<Page, TouchState>();

/** The device of the project, not the mode of the moment: that one follows the last device used (inputMode.ts). */
export const isTouch = (page: Page) => page.evaluate(() => navigator.maxTouchPoints > 0);

async function touchState(page: Page): Promise<TouchState | null> {
  if (!(await isTouch(page))) return null;
  let t = touchStates.get(page);
  if (!t) {
    t = { cdp: await page.context().newCDPSession(page), fingers: new Map(), helmKeys: new Set() };
    touchStates.set(page, t);
  }
  // A .click() earlier in the test was a mouse: a finger on the open sea brings the controls back.
  if (await page.evaluate(() => document.querySelector('[data-match]') !== null && document.documentElement.dataset.input !== 'touch')) {
    const { width, height } = page.viewportSize()!;
    await page.touchscreen.tap(width / 2, height / 2);
  }
  return t;
}

/** Puts a named finger on the glass, or slides it when it is already there (real multi-touch through CDP). */
async function putFinger(t: TouchState, name: string, x: number, y: number) {
  const known = t.fingers.get(name);
  // Chrome knows 32 touch points: a finger that comes back takes a number nobody holds.
  let id = known?.id ?? 1;
  if (!known) while ([...t.fingers.values()].some((f) => f.id === id)) id += 1;
  t.fingers.set(name, { x, y, id });
  await t.cdp.send('Input.dispatchTouchEvent', { type: known ? 'touchMove' : 'touchStart', touchPoints: [...t.fingers.values()] });
}

async function liftFinger(t: TouchState, name: string) {
  const finger = t.fingers.get(name);
  if (!finger) return;
  t.fingers.delete(name);
  // CDP: the points listed in a touchEnd are the ones that leave the glass.
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [finger] });
}

/** A named finger goes down on a point of the glass, next to whatever fingers are already there; no-op without touch. */
export async function fingerDown(page: Page, name: string, x: number, y: number) {
  const t = await touchState(page);
  if (t) await putFinger(t, name, x, y);
}

export async function fingerUp(page: Page, name: string) {
  const t = await touchState(page);
  if (t) await liftFinger(t, name);
}

/** Points the direction stick at a SCREEN angle (0 = right, clockwise). */
export async function pointHelm(page: Page, angle: number, pull = FULL_SAIL) {
  const t = await touchState(page);
  if (!t) throw new Error('There is no direction stick on this device');
  const box = await page.getByTestId('helm').boundingBox();
  if (!box) throw new Error('The direction stick is not visible');
  const reach = box.width * 0.36 * pull;
  await putFinger(t, 'helm', box.x + box.width / 2 + Math.cos(angle) * reach, box.y + box.height / 2 + Math.sin(angle) * reach);
}

export async function releaseHelm(page: Page) {
  const t = await touchState(page);
  if (t) await liftFinger(t, 'helm');
}

/** What the held steering keys mean on the stick: ahead, or a point well to one side of the bow. */
async function steerWithHelm(page: Page, t: TouchState) {
  if (t.helmKeys.size === 0) return liftFinger(t, 'helm');
  const s = await state(page);
  const side = (t.helmKeys.has('KeyD') ? 1 : 0) - (t.helmKeys.has('KeyA') ? 1 : 0);
  await pointHelm(page, s.player.heading + side * 2, t.helmKeys.has('KeyW') ? FULL_SAIL : TURN_ONLY);
}

/**
 * Presses a control the way the current device would: a real key on desktop; on touch devices a
 * finger on a cannon, or one on the direction stick that stands for all the steering keys.
 */
export async function press(page: Page, key: string) {
  const t = await touchState(page);
  if (!t) return page.keyboard.down(key);
  if (HELM_KEYS.has(key)) {
    t.helmKeys.add(key);
    return steerWithHelm(page, t);
  }
  const box = await page.getByRole('button', { name: CANNON[key]!, exact: true }).boundingBox();
  if (!box) throw new Error(`Touch control for ${key} is not visible`);
  await putFinger(t, key, box.x + box.width / 2, box.y + box.height / 2);
}

export async function release(page: Page, key: string) {
  const t = await touchState(page);
  if (!t) return page.keyboard.up(key);
  if (!HELM_KEYS.has(key)) return liftFinger(t, key);
  t.helmKeys.delete(key);
  await steerWithHelm(page, t);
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

/** Takes one of the cards on the table, the way the device would: a tap or its number. */
export async function takeCard(page: Page, index = 0) {
  const cards = page.getByTestId('choice').getByRole('button');
  await expect(cards.nth(index)).toBeVisible();
  // The cards refuse an answer while they are falling, in the rules and on the screen.
  await advance(page, 500);
  await page.waitForTimeout(450);
  if (await isTouch(page)) await cards.nth(index).tap();
  else await page.keyboard.press(`Digit${index + 1}`);
  await advance(page, 50);
}

export async function playWithBot(page: Page, maxMs: number, until?: (s: GameState) => boolean) {
  const held = new Set<string>();
  let elapsed = 0;
  let s = await state(page);
  const home = { x: s.config.arena.width / 2, y: s.config.arena.height / 2 };
  while (elapsed < maxMs && s.phase === 'running' && !(until?.(s) ?? false)) {
    if (s.choice) {
      for (const key of held) await release(page, key);
      held.clear();
      await takeCard(page);
      s = await state(page);
      continue;
    }
    const keys = decide(s.player, s.enemies, home);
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

/** Turns until the bow points at (x, y): with A/D, or by pointing the stick there without sailing. */
export async function aimAt(page: Page, x: number, y: number, tolerance = 0.05) {
  const touch = await isTouch(page);
  for (let i = 0; i < 200; i++) {
    const s = await state(page);
    const course = Math.atan2(y - s.player.y, x - s.player.x);
    const diff = wrap(course - s.player.heading);
    if (Math.abs(diff) <= tolerance) return touch ? releaseHelm(page) : undefined;
    if (touch) {
      await pointHelm(page, course, TURN_ONLY);
      await advance(page, 50);
    } else {
      await hold(page, diff > 0 ? 'KeyD' : 'KeyA', Math.min(100, Math.max(1000 / 60, Math.abs(diff) * 300)));
    }
  }
  throw new Error('Could not aim');
}

/** Opens Ranking or Match History from the menu; on most screens the log takes the place of the menu. */
export async function openLog(page: Page, name: 'Ranking' | 'Match History') {
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

export async function closeLog(page: Page) {
  await page.getByRole('region', { name: "Captain's log" }).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Quick Battle' })).toBeVisible();
}

/** Picks a network scenario in the Network Lab, starting from the menu. */
export async function chooseScenario(page: Page, scenario: ScenarioId) {
  await page.getByRole('button', { name: 'Network Lab' }).click();
  const lab = page.getByRole('dialog', { name: 'Network Lab' });
  await lab.locator(`input[name="scenario"][value="${scenario}"]`).check();
  await lab.getByRole('button', { name: 'Close' }).click();
  await expect(lab).toBeHidden();
}

/** Signed distance to the outline of an island, coves included. */
export const islandDistance = (px: number, py: number, island: IslandConfig) => shoreDistance(px, py, island);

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
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__?.advance(3000)).catch(() => undefined);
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

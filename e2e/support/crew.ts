import { expect, type Page } from '@playwright/test';
import { advance, fingerDown, fingerUp, isTouch, pointHelm, press, release, releaseHelm, state } from './game';

/** Starts an adventure from the menu: a voyage with a crew and no clock. */
export async function startVoyage(page: Page) {
  const button = page.getByRole('button', { name: 'Adventure' });
  await ((await isTouch(page)) ? button.tap() : button.click());
  await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
  await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
  if (await isTouch(page)) {
    // The first finger on the glass brings the touch controls.
    const { width, height } = page.viewportSize()!;
    await page.touchscreen.tap(width / 2, height * 0.3);
  }
  await advance(page, 50);
}

export const crew = async (page: Page) => (await state(page)).crew!;

/** The pirate under the player's hands. */
export async function me(page: Page) {
  const c = await crew(page);
  return c.actors.find((a) => a.id === c.seat)!;
}

/** The context button of the device: F on a keyboard, the brass plate under a finger. */
export async function use(page: Page) {
  if (await isTouch(page)) {
    await page.getByTestId('crew-prompt').tap();
    await advance(page, 50);
  } else {
    await page.keyboard.down('KeyF');
    await advance(page, 50);
    await page.keyboard.up('KeyF');
  }
}

/** One of the pirate's own buttons for a moment: a key, or the round button on the glass. */
export async function crewButton(page: Page, what: 'Jump' | 'Fire' | 'Switch pirate' | 'Change camera', ms = 50) {
  const KEY = { Jump: 'Space', Fire: 'Space', 'Switch pirate': 'Tab', 'Change camera': 'KeyV' } as const;
  if (await isTouch(page)) {
    const box = (await page.getByRole('button', { name: what, exact: true }).boundingBox())!;
    await fingerDown(page, what, box.x + box.width / 2, box.y + box.height / 2);
    await advance(page, ms);
    await fingerUp(page, what);
  } else {
    await page.keyboard.down(KEY[what]);
    await advance(page, ms);
    await page.keyboard.up(KEY[what]);
  }
}

const WALK = { forward: ['KeyW', -Math.PI / 2], back: ['KeyS', Math.PI / 2], left: ['KeyA', Math.PI], right: ['KeyD', 0] } as const;

/** Walks as seen by the camera, the way the device does it: W/A/S/D, or the stick pulled that way. */
export async function walk(page: Page, way: keyof typeof WALK, ms: number, { run = false, jumpAt }: { run?: boolean; jumpAt?: number } = {}) {
  const touch = await isTouch(page);
  const [key, angle] = WALK[way];
  // The stick runs when it is pulled all the way.
  if (touch) await pointHelm(page, angle, run ? 1 : 0.7);
  else {
    await page.keyboard.down(key);
    if (run) await page.keyboard.down('ShiftLeft');
  }
  if (jumpAt === undefined) await advance(page, ms);
  else {
    await advance(page, jumpAt);
    await crewButton(page, 'Jump', 100);
    await advance(page, Math.max(0, ms - jumpAt - 100));
  }
  if (touch) await releaseHelm(page);
  else {
    await page.keyboard.up(key);
    if (run) await page.keyboard.up('ShiftLeft');
  }
}

/** Heads for a point of the sea chart for a while, whatever way the camera looks: the nearest of W/A/S/D, or the stick. */
export async function headFor(page: Page, x: number, y: number, ms: number) {
  const c = await crew(page);
  const at = c.actors.find((a) => a.id === c.seat)!.sea;
  const turn = Math.atan2(y - at.y, x - at.x) - c.camera.yaw;
  if (await isTouch(page)) {
    await pointHelm(page, turn - Math.PI / 2, 1);
    await advance(page, ms);
    return releaseHelm(page);
  }
  // Forward is where the camera looks; a quarter turn clockwise is to its right.
  const ways = ['KeyW', 'KeyD', 'KeyS', 'KeyA'] as const;
  const key = ways[((Math.round(turn / (Math.PI / 2)) % 4) + 4) % 4]!;
  await page.keyboard.down(key);
  await advance(page, ms);
  await page.keyboard.up(key);
}

/** Walks to a spot of the player's deck (x to the bow, z to starboard), however the ship lies and wherever the camera looks. */
export async function walkTo(page: Page, x: number, z: number, near = 1.6) {
  const touch = await isTouch(page);
  let last = Infinity;
  for (let i = 0; i < 160; i++) {
    const s = await state(page);
    const c = s.crew!;
    const at = c.actors.find((a) => a.id === c.seat)!;
    const far = Math.hypot(at.x - x, at.z - z);
    if (far <= near) return;
    const h = s.player.heading;
    // On the sea chart, then as the camera sees it; something in the way (the wheel, a mast) is walked round.
    const blocked = far > last - 0.15;
    last = far;
    const turn = Math.atan2(Math.sin(h) * (x - at.x) + Math.cos(h) * (z - at.z), Math.cos(h) * (x - at.x) - Math.sin(h) * (z - at.z)) - c.camera.yaw + (blocked ? 1.2 : 0);
    if (touch) {
      await pointHelm(page, turn - Math.PI / 2, 0.7);
      await advance(page, blocked ? 350 : 100);
      await releaseHelm(page);
      continue;
    }
    const [ahead, right] = [Math.cos(turn), Math.sin(turn)];
    const keys = [ahead > 0.38 ? 'KeyW' : ahead < -0.38 ? 'KeyS' : null, right > 0.38 ? 'KeyD' : right < -0.38 ? 'KeyA' : null].filter((k) => k !== null);
    for (const k of keys) await page.keyboard.down(k);
    await advance(page, blocked ? 350 : 100);
    for (const k of keys) await page.keyboard.up(k);
  }
  const at = await me(page);
  expect(Math.hypot(at.x - x, at.z - z), 'the pirate never got there').toBeLessThanOrEqual(near);
}

/** Goes to a point of the sea chart on foot, swimming or at the paddle, wherever the camera looks. */
export async function seaTo(page: Page, x: number, y: number, near = 3, maxSteps = 260) {
  const touch = await isTouch(page);
  let last = Infinity;
  for (let i = 0; i < maxSteps; i++) {
    const c = await crew(page);
    const at = c.actors.find((a) => a.id === c.seat)!.sea;
    const far = Math.hypot(at.x - x, at.y - y);
    if (far <= near) return;
    const blocked = far > last - 0.1 && i > 3;
    last = far;
    const turn = Math.atan2(y - at.y, x - at.x) - c.camera.yaw + (blocked ? 1.2 : 0);
    const ms = blocked ? 400 : far > 30 ? 300 : 100;
    if (touch) {
      await pointHelm(page, turn - Math.PI / 2, 0.7);
      await advance(page, ms);
      await releaseHelm(page);
      continue;
    }
    const [ahead, right] = [Math.cos(turn), Math.sin(turn)];
    const keys = [ahead > 0.38 ? 'KeyW' : ahead < -0.38 ? 'KeyS' : null, right > 0.38 ? 'KeyD' : right < -0.38 ? 'KeyA' : null].filter((k) => k !== null);
    for (const k of keys) await page.keyboard.down(k);
    await advance(page, ms);
    for (const k of keys) await page.keyboard.up(k);
  }
  const at = (await me(page)).sea;
  expect(Math.hypot(at.x - x, at.y - y), 'the pirate never got there').toBeLessThanOrEqual(near);
}

/** Stops new enemies and lays the ship off the beach of the first buried chest. */
export const layOff = (page: Page, off?: number, guards = false) => page.evaluate(([o, g]) => window.__PIRATE_BATTLE_TEST__!.layOff(o as number | undefined, g as boolean), [off, guards] as const);

/** One of the buttons of a fight for a moment: a key, or its round button on the glass. */
export async function fightButton(page: Page, what: 'Strike' | 'Block' | 'Pistol' | 'Dodge', ms = 50) {
  const KEY = { Strike: 'KeyJ', Block: 'KeyL', Pistol: 'KeyI', Dodge: 'KeyH' } as const;
  if (await isTouch(page)) {
    const box = (await page.getByRole('button', { name: what, exact: true }).boundingBox())!;
    await fingerDown(page, what, box.x + box.width / 2, box.y + box.height / 2);
    await advance(page, ms);
    await fingerUp(page, what);
  } else {
    await page.keyboard.down(KEY[what]);
    await advance(page, ms);
    await page.keyboard.up(KEY[what]);
  }
}

/** A hit on the hull that no enemy fired. */
export const strike = (page: Page, amount: number) => page.evaluate((n) => window.__PIRATE_BATTLE_TEST__!.strike(n), amount);

/** Advances until the crew satisfies `done`, at most `maxMs`. */
export async function until(page: Page, done: (c: Awaited<ReturnType<typeof crew>>) => boolean, maxMs = 20_000, stepMs = 100) {
  for (let t = 0; t < maxMs; t += stepMs) {
    const c = await crew(page);
    if (done(c)) return c;
    await advance(page, stepMs);
  }
  const c = await crew(page);
  expect(done(c), 'the crew never got there').toBe(true);
  return c;
}

export { press, release };

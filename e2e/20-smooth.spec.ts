import { expect, test, type Page } from '@playwright/test';
import { crewButton, startVoyage } from './support/crew';
import { advance, isTouch, openApp, pointHelm, releaseHelm, state } from './support/game';

/**
 * The deck camera must run smooth: the poses of the puppets are held (that is the stop motion), but
 * the ship, the pirate's place and the lens move on every frame, whatever the frames are. Measured,
 * not looked at: frame by frame, what the lens sees may not jump.
 */

type V3 = [number, number, number];
type Q = [number, number, number, number];
interface Sample {
  ms: number;
  eye: V3;
  turn: Q;
  deck: { at: V3; turn: Q } | null;
  pirate: V3 | null;
  low: number;
  ships: Array<{ id: number; x: number; z: number; turn: number }>;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const long = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** The turn from one attitude to the next, as a vector: axis times angle. */
function spin(a: Q, b: Q): V3 {
  const [ax, ay, az, aw] = [-a[0], -a[1], -a[2], a[3]];
  let [x, y, z, w] = [aw * b[0] + ax * b[3] + ay * b[2] - az * b[1], aw * b[1] - ax * b[2] + ay * b[3] + az * b[0], aw * b[2] + ax * b[1] - ay * b[0] + az * b[3], aw * b[3] - ax * b[0] - ay * b[1] - az * b[2]];
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w];
  const s = Math.hypot(x, y, z);
  const angle = 2 * Math.atan2(s, w);
  return s < 1e-9 ? [0, 0, 0] : [(x / s) * angle, (y / s) * angle, (z / s) * angle];
}

/**
 * The largest jump in a strip of frames: how far each picture is from where the two before it said
 * it would be. Steady motion gives zero at any frame length; a teleport gives its whole length.
 */
function jumps(frames: Sample[]) {
  const worst = { deck: 0, deckTurn: 0, pirate: 0, eye: 0, eyeTurn: 0, ships: 0 };
  for (let i = 2; i < frames.length; i++) {
    const [a, b, c] = [frames[i - 2]!, frames[i - 1]!, frames[i]!];
    const k = c.ms / b.ms;
    const off = (pa: V3, pb: V3, pc: V3) => long(sub(sub(pc, pb), sub(pb, pa).map((v) => v * k) as V3));
    const offTurn = (qa: Q, qb: Q, qc: Q) => long(sub(spin(qb, qc), spin(qa, qb).map((v) => v * k) as V3));
    worst.eye = Math.max(worst.eye, off(a.eye, b.eye, c.eye));
    worst.eyeTurn = Math.max(worst.eyeTurn, offTurn(a.turn, b.turn, c.turn));
    if (a.deck && b.deck && c.deck) {
      worst.deck = Math.max(worst.deck, off(a.deck.at, b.deck.at, c.deck.at));
      worst.deckTurn = Math.max(worst.deckTurn, offTurn(a.deck.turn, b.deck.turn, c.deck.turn));
    }
    if (a.pirate && b.pirate && c.pirate) worst.pirate = Math.max(worst.pirate, off(a.pirate, b.pirate, c.pirate));
    for (const ship of c.ships) {
      const [sa, sb] = [a.ships.find((s) => s.id === ship.id), b.ships.find((s) => s.id === ship.id)];
      if (sa && sb) worst.ships = Math.max(worst.ships, off([sa.x, 0, sa.z], [sb.x, 0, sb.z], [ship.x, 0, ship.z]));
    }
  }
  return worst;
}

const film = (page: Page, deltas: number[]) => page.evaluate((d) => window.__PIRATE_BATTLE_TEST__!.film(d) as unknown as Sample[], deltas);

const RHYTHMS = {
  'sixty frames a second': (n: number) => Array.from({ length: n }, () => 1000 / 60),
  'uneven frames': (n: number) => Array.from({ length: n }, (_, i) => [16, 33, 50, 16, 16, 33, 16, 50][i % 8]!),
} as const;

for (const [name, frames] of Object.entries(RHYTHMS)) {
  test(`on deck nothing jumps: ${name}`, async ({ page }) => {
    test.skip(await isTouchProject(page), 'keys drive this one; the stick has its own test below');
    await openApp(page, { seed: 4, query: '&playerHp=1000' });
    await startVoyage(page);
    await advance(page, 500);
    const down = (code: string) => page.keyboard.down(code);
    const up = (code: string) => page.keyboard.up(code);
    const report: Record<string, ReturnType<typeof jumps>> = {};

    // Down to the deck at the wheel, and under way.
    await down('KeyV');
    await film(page, frames(3));
    await up('KeyV');
    await film(page, frames(90));
    expect((await state(page)).crew!.camera.low).toBe(1);

    await down('KeyW');
    report.sail = jumps(await film(page, frames(150)));
    await down('KeyD');
    report.turn = jumps(await film(page, frames(150)));
    await up('KeyD');
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.strike(22));
    report.hit = jumps(await film(page, frames(90)));
    await down('KeyA');
    report.turnBack = jumps(await film(page, frames(120)));
    await up('KeyA');
    await up('KeyW');
    report.coast = jumps(await film(page, frames(90)));

    // Off the wheel, about the deck, a jump, another pirate.
    await down('KeyF');
    await film(page, frames(3));
    await up('KeyF');
    report.leave = jumps(await film(page, frames(60)));
    await down('KeyD');
    report.walk = jumps(await film(page, frames(60)));
    await up('KeyD');
    await down('KeyW');
    await down('ShiftLeft');
    report.run = jumps(await film(page, frames(120)));
    await up('ShiftLeft');
    await up('KeyW');
    await film(page, frames(24)); // the pirate comes to a stop
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.strike(22));
    report.stand = jumps(await film(page, frames(90)));
    await down('Tab');
    await film(page, frames(2));
    await up('Tab');
    report.swap = jumps(await film(page, frames(90)));

    console.log(`SMOOTH ${name} ${JSON.stringify(report, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))}`);

    // At the wheel and standing still the deck is all but fixed in the picture: a tremble of the hull would show at once.
    for (const part of ['sail', 'turn', 'hit', 'turnBack', 'coast', 'stand'] as const) {
      expect(report[part]!.deck, `deck in the picture, ${part}`).toBeLessThan(0.3);
      expect(report[part]!.deckTurn, `turn of the deck in the picture, ${part}`).toBeLessThan(0.006);
      expect(report[part]!.pirate, `pirate in the picture, ${part}`).toBeLessThan(0.3);
    }
    // Whatever happens, neither the lens nor what it follows teleports.
    for (const [part, worst] of Object.entries(report)) {
      expect(worst.eye, `lens, ${part}`).toBeLessThan(2.5);
      expect(worst.eyeTurn, `turn of the lens, ${part}`).toBeLessThan(0.03);
      expect(worst.deck, `deck in the picture, ${part}`).toBeLessThan(2.5);
      expect(worst.pirate, `pirate in the picture, ${part}`).toBeLessThan(2.5);
      expect(worst.ships, `other ships, ${part}`).toBeLessThan(3.5);
    }
  });
}

const isTouchProject = (page: Page) => isTouch(page);

test('from the deck the stick steers by left and right, not by the chart', async ({ page }) => {
  test.skip(!(await isTouch(page)), 'the stick is a thing of the glass');
  await openApp(page, { seed: 4 });
  await startVoyage(page);
  await crewButton(page, 'Change camera');
  await advance(page, 1200);
  expect((await state(page)).crew!.camera.low).toBe(1);
  const before = (await state(page)).player;
  // Up on the stick: ahead, whatever way the bow points on the chart.
  await pointHelm(page, -Math.PI / 2);
  await advance(page, 2500);
  const ahead = (await state(page)).player;
  expect(ahead.speed).toBeGreaterThan(60);
  expect(Math.abs(ahead.heading - before.heading)).toBeLessThan(0.05);
  // To the right: she turns to starboard and keeps turning, where a chart heading would stop her at east.
  await pointHelm(page, 0);
  await advance(page, 1500);
  const first = (await state(page)).player.heading;
  await advance(page, 1500);
  const second = (await state(page)).player.heading;
  await releaseHelm(page);
  const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  expect(turn(ahead.heading, first)).toBeGreaterThan(0.6);
  expect(turn(first, second)).toBeGreaterThan(0.6);
  // And to the left she comes back.
  await pointHelm(page, Math.PI);
  await advance(page, 1000);
  await releaseHelm(page);
  expect(turn(second, (await state(page)).player.heading)).toBeLessThan(-0.3);
});

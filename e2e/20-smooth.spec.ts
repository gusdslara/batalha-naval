import { expect, test, type Page } from '@playwright/test';
import { crewButton, layOff, seaTo, startVoyage, until, walkTo } from './support/crew';
import { advance, events, isTouch, openApp, pointHelm, releaseHelm, state } from './support/game';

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
  deck: { ship: number; at: V3; turn: Q } | null;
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
    // (Stepping from one deck to another changes which deck is meant, not where anything is.)
    if (a.deck && b.deck && c.deck && a.deck.ship === b.deck.ship && b.deck.ship === c.deck.ship) {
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

/* ------------------------------------------------------------------ the newer mechanics, by the same measure */

const meet = (page: Page, kind: 'shooter' | 'chaser', boards = false) => page.evaluate(([k, b]) => window.__PIRATE_BATTLE_TEST__!.meet(k as 'shooter' | 'chaser', b as boolean), [kind, boards] as const);
type Report = Record<string, ReturnType<typeof jumps>>;
const round = (report: Report) => JSON.stringify(report, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));

/** Nothing the lens follows may teleport, whatever the pirate is doing. */
function steady(report: Report) {
  for (const [part, worst] of Object.entries(report)) {
    expect(worst.eye, `lens, ${part}`).toBeLessThan(2.5);
    expect(worst.eyeTurn, `turn of the lens, ${part}`).toBeLessThan(0.03);
    expect(worst.deck, `deck in the picture, ${part}`).toBeLessThan(2.5);
    expect(worst.pirate, `pirate in the picture, ${part}`).toBeLessThan(2.5);
    expect(worst.ships, `other ships, ${part}`).toBeLessThan(3.5);
  }
}

/** A key for a few frames, then the strip that follows. */
async function tap(page: Page, codes: string[], strip: number[]) {
  for (const code of codes) await page.keyboard.down(code);
  const first = await film(page, strip.slice(0, 3));
  for (const code of codes) await page.keyboard.up(code);
  return [...first, ...(await film(page, strip.slice(3)))];
}

for (const [name, frames] of Object.entries(RHYTHMS)) {
  test(`grapnels, a dodge, a shove, the swing and the line do not jump: ${name}`, async ({ page }) => {
    test.skip(await isTouchProject(page), 'keys drive this one');
    test.slow();
    await openApp(page, { seed: 4, query: '&playerHp=1000' });
    await startVoyage(page);
    await advance(page, 300);
    const report: Report = {};
    // On deck at the wheel, a sloop alongside: the lines haul her in under the lens.
    await tap(page, ['KeyV'], frames(90));
    const prize = await meet(page, 'shooter');
    report.haul = jumps(await tap(page, ['KeyG'], frames(240)));
    expect((await state(page)).crew!.links[0]?.taut).toBe(true);
    report.leave = jumps(await tap(page, ['KeyF'], frames(60)));
    report.dodge = jumps(await tap(page, ['KeyH'], frames(50)));
    report.shove = jumps(await tap(page, ['KeyL', 'KeyJ'], frames(50)));
    report.cut = jumps(await tap(page, ['KeyJ'], frames(40)));

    // The rope at the mast, out over her deck and home again without letting go.
    await walkTo(page, -8, 5, 2.5);
    await until(page, (c) => c.hud?.use === 'swing', 3000);
    report.swing = jumps(await tap(page, ['KeyF'], frames(Math.ceil(3.6 * 60))));
    expect((await state(page)).crew!.actors.find((a) => a.mode === 'cross')).toBeUndefined();

    // And over on the line, onto her planks.
    const rope = (await state(page)).crew!.links[0]!.ropes[0]!;
    for (let i = 0; i < 120 && (await state(page)).crew!.hud?.use !== 'rope'; i++) await seaTo(page, rope.ours.x, rope.ours.y, 0, 1).catch(() => undefined);
    report.rope = jumps(await tap(page, ['KeyF'], frames(Math.ceil(7 * 60))));
    const c = (await state(page)).crew!;
    expect(c.actors.find((a) => a.id === c.seat)!.ship).toBe(prize);

    console.log(`SMOOTH boarding ${name} ${round(report)}`);
    steady(report);
  });

  test(`anchor, plank, sand and canoe do not jump: ${name}`, async ({ page }) => {
    test.skip(await isTouchProject(page), 'keys drive this one');
    test.slow();
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    // Too far for the plank to reach: it is a springboard, and the canoe is the way.
    await layOff(page, 110);
    await advance(page, 300);
    const report: Report = {};
    await tap(page, ['KeyF'], frames(40));
    await walkTo(page, 17, 4.6);
    report.anchor = jumps(await tap(page, ['KeyF'], frames(60)));
    await walkTo(page, -4, 15);
    await until(page, (c) => c.hud?.use === 'launch', 3000);
    report.launch = jumps(await tap(page, ['KeyF'], frames(60)));
    expect((await state(page)).crew!.hud?.state).toBe('row');
    await page.keyboard.down('KeyW');
    report.row = jumps(await film(page, frames(150)));
    await page.keyboard.down('KeyD');
    report.rowTurn = jumps(await film(page, frames(120)));
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    report.drift = jumps(await film(page, frames(60)));
    // Onto the sand and out of the canoe.
    const chest = (await state(page)).crew!.loot.find((l) => l.state === 'buried')!;
    for (let i = 0; i < 200 && !(await state(page)).crew!.boat.beached; i++) await seaTo(page, chest.beach.x, chest.beach.y, 0, 1).catch(() => undefined);
    await until(page, (c) => c.hud?.use === 'ashore', 3000);
    report.ashore = jumps(await tap(page, ['KeyF'], frames(60)));
    await page.keyboard.down('KeyW');
    report.sand = jumps(await film(page, frames(90)));
    await page.keyboard.up('KeyW');

    console.log(`SMOOTH shore ${name} ${round(report)}`);
    steady(report);
  });

  test(`the plank does not jump: ${name}`, async ({ page }) => {
    test.skip(await isTouchProject(page), 'keys drive this one');
    test.slow();
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await layOff(page);
    await advance(page, 300);
    const report: Report = {};
    await tap(page, ['KeyF'], frames(40));
    await walkTo(page, 17, 4.6);
    await tap(page, ['KeyF'], frames(40));
    await walkTo(page, 25.5, 11.5);
    await until(page, (c) => c.hud?.use === 'plank', 3000);
    report.plank = jumps(await tap(page, ['KeyF'], frames(Math.ceil(6 * 60))));
    const c = (await state(page)).crew!;
    expect(c.actors.find((a) => a.id === c.seat)!.ship).toBe(0);
    console.log(`SMOOTH plank ${name} ${round(report)}`);
    steady(report);
  });

  test(`seen from the deck, running aground and being rammed do not jump: ${name}`, async ({ page }) => {
    test.skip(await isTouchProject(page), 'keys drive this one');
    test.slow();
    await openApp(page, { seed: 5, query: '&playerHp=1000' });
    await startVoyage(page);
    // Broadside to a beach, a little way off; down to the deck at the wheel.
    await layOff(page, 150);
    await advance(page, 300);
    await tap(page, ['KeyV'], frames(90));
    expect((await state(page)).crew!.camera.low).toBe(1);
    const report: Report = {};
    // Straight at the sand until the keel is in it, and on for a while as she grinds.
    const beach = (await state(page)).crew!.loot.find((l) => l.state === 'buried')!.beach;
    const strip: Sample[] = [];
    await page.keyboard.down('KeyW');
    for (let i = 0, since = -1; i < 60 && since < 6; i++) {
      const p = (await state(page)).player;
      const off = Math.atan2(Math.sin(Math.atan2(beach.y - p.y, beach.x - p.x) - p.heading), Math.cos(Math.atan2(beach.y - p.y, beach.x - p.x) - p.heading));
      const key = off > 0.08 ? 'KeyD' : off < -0.08 ? 'KeyA' : null;
      if (key) await page.keyboard.down(key);
      strip.push(...(await film(page, frames(240).slice(i * 4, i * 4 + 20))));
      if (key) await page.keyboard.up(key);
      if (since >= 0 || (await events(page)).some((e) => e.type === 'aground')) since += 1;
    }
    report.aground = jumps(strip);
    expect((await events(page)).some((e) => e.type === 'aground'), 'she never ran aground').toBe(true);
    // Off again, astern is not a thing: round the other way.
    await page.keyboard.down('KeyA');
    report.off = jumps(await film(page, frames(240)));
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyW');
    // A chaser that blows itself up on the hull.
    await meet(page, 'chaser');
    report.rammed = jumps(await film(page, frames(360)));
    expect((await events(page)).some((e) => e.type === 'chaserRammed'), 'the chaser never arrived').toBe(true);
    console.log(`SMOOTH aground ${name} ${round(report)}`);
    steady(report);
    // The deck stays put in the picture through all of it: the lens stands on it.
    for (const part of ['aground', 'off', 'rammed'] as const) expect(report[part]!.deck, `deck in the picture, ${part}`).toBeLessThan(0.6);
  });
}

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

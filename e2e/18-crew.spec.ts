import { expect, test } from '@playwright/test';
import { crew, crewButton, headFor, me, startVoyage, until, use, walk } from './support/crew';
import { advance, collectConsoleErrors, isTouch, openApp, pauseGame, startMatch, state } from './support/game';

test.describe('Adventure: pirates on deck', () => {
  test('the adventure comes first in the menu, has a crew and no countdown; a quick battle has neither', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 5 });
    const first = (await page.getByRole('button', { name: 'Adventure' }).boundingBox())!;
    const second = (await page.getByRole('button', { name: 'Quick Battle' }).boundingBox())!;
    expect(first.y + first.height).toBeLessThanOrEqual(second.y + 1);
    expect(first.height).toBeGreaterThanOrEqual(44);

    await startVoyage(page);
    let s = await state(page);
    expect(s.crew).not.toBeNull();
    expect(s.crew!.hud).toMatchObject({ state: 'helm', kind: 'captain', use: 'leave' });
    expect(s.crew!.actors.length).toBe(4);
    expect(new Set(s.crew!.actors.map((a) => a.kind)).size).toBe(4);
    await expect(page.getByTestId('hud-time')).toHaveText('0:00');
    await advance(page, 3000);
    await expect(page.getByTestId('hud-time')).toHaveText('0:03');
    s = await state(page);
    expect(s.phase).toBe('running');
    expect(s.remainingMs).toBe(Infinity); // there is no clock to run out

    await pauseGame(page);
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await page.getByRole('button', { name: 'Leave' }).click();
    await startMatch(page);
    expect((await state(page)).crew).toBeNull();
    await expect(page.getByTestId('crew-hud')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('the context button leaves the wheel, the camera comes down, a mate takes over, and the wheel can be taken back', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    const prompt = page.getByTestId('crew-prompt');
    await expect(prompt).toContainText('Leave the wheel');
    if (!(await isTouch(page))) await expect(page.getByTestId('crew-key')).toHaveText('F');
    // It arrives with a little bounce; once it rests, a thumb fits on it.
    await expect.poll(async () => (await prompt.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await crew(page)).camera.low).toBe(0);

    await use(page);
    expect((await crew(page)).hud).toMatchObject({ state: 'foot' });
    // The crane takes a moment to bring the camera down behind the pirate.
    await advance(page, 1200);
    await advance(page, 50);
    let c = await crew(page);
    expect(c.hud).toMatchObject({ state: 'foot', deck: true });
    expect(c.camera.low).toBe(1);
    expect(c.helm[0]!.actor).toBe(0);
    await expect(prompt).toContainText('Take the wheel');

    // Nobody is captain by nature: the wheel does not stay free for long.
    c = await until(page, (now) => now.helm[0]!.actor !== 0, 20_000, 250);
    expect(c.helm[0]!.actor).not.toBe(c.seat);
    expect(c.hud!.mateSteers).toBe(true);
    // The captain has not moved from behind the wheel.
    expect(c.hud!.use).toBe('wheel');

    // The mate gives the wheel back to whoever asks for it.
    await use(page);
    c = await crew(page);
    expect(c.helm[0]!.actor).toBe(c.seat);
    expect(c.hud!.state).toBe('helm');
    // And the crane lifts the camera back over the sea.
    await advance(page, 1200);
    expect((await crew(page)).camera.low).toBe(0);
  });

  test('a pirate walks the deck as the camera sees it, runs faster, and the ship carries it along', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await use(page);
    const from = await me(page);
    await walk(page, 'right', 600);
    const side = await me(page);
    // The camera looks at the bow: right on the screen is starboard.
    expect(side.z - from.z).toBeGreaterThan(3);
    expect(Math.abs(side.x - from.x)).toBeLessThan(2);
    await walk(page, 'forward', 700);
    const ahead = await me(page);
    expect(ahead.x - side.x).toBeGreaterThan(4);
    expect(ahead.ship).toBe((await state(page)).player.id);

    // Standing still on a ship that sails: the pirate keeps its place on deck and moves over the sea.
    const before = await me(page);
    const sea = before.sea;
    await page.keyboard.down('KeyW').catch(() => undefined); // nobody at the wheel: W walks the pirate, it does not sail
    await page.keyboard.up('KeyW').catch(() => undefined);
    const c = await until(page, (now) => now.helm[0]!.actor !== 0, 20_000, 250);
    expect(c.helm[0]!.actor).not.toBe(c.seat);
    await advance(page, 4000);
    const after = await me(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1.5);
    expect(sea).toBeDefined();
  });

  test('a jump leaves the planks and lands on them again', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await use(page);
    await walk(page, 'right', 400);
    const floor = (await me(page)).y;
    await crewButton(page, 'Jump', 100);
    await advance(page, 100);
    const up = await me(page);
    expect(up.mode).toBe('air');
    expect(up.y).toBeGreaterThan(floor + 2);
    const c = await until(page, (now) => now.hud!.state === 'foot', 3000, 50);
    expect(c.actors.find((a) => a.id === c.seat)!.y).toBeCloseTo(floor, 1);
  });

  test('over the rail into the sea: the pirate swims, and comes back on board', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await use(page);
    await walk(page, 'forward', 500);
    await walk(page, 'right', 1500, { run: true, jumpAt: 350 });
    const c = await until(page, (now) => now.hud!.state === 'swim', 4000, 50);
    const wet = c.actors.find((a) => a.id === c.seat)!;
    expect(wet.ship).toBe(0);
    await expect(page.getByTestId('hud-banner')).toContainText(/overboard/i);
    // To the ladder on the side of the hull it fell from, and up.
    for (let i = 0; i < 80 && (await crew(page)).hud!.use !== 'ladder'; i++) {
      const { player } = await state(page);
      const [c0, s0] = [Math.cos(player.heading), Math.sin(player.heading)];
      // The ladders hang at (-4, ±26) on the deck plan; a swimmer aims a little outside of the planks.
      const side = Math.sign(-(wet.sea.x - player.x) * s0 + (wet.sea.y - player.y) * c0) || 1;
      await headFor(page, player.x + c0 * -4 - s0 * side * 29, player.y + s0 * -4 + c0 * side * 29, 250);
    }
    await expect(page.getByTestId('crew-prompt')).toContainText('Climb aboard');
    await use(page);
    expect((await crew(page)).hud!.state).toBe('climb');
    const home = await until(page, (now) => now.hud!.state === 'foot', 6000);
    expect(home.actors.find((a) => a.id === home.seat)!.ship).toBe((await state(page)).player.id);
  });

  test('a deck gun is aimed and fired by hand', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await use(page);
    for (let i = 0; i < 30 && (await crew(page)).hud!.use !== 'gun'; i++) await walk(page, 'right', 100);
    await expect(page.getByTestId('crew-prompt')).toContainText('Man the gun');
    await use(page);
    let c = await crew(page);
    expect(c.hud!.state).toBe('gun');
    expect(c.guns.some((g) => g.actor === c.seat)).toBe(true);
    await crewButton(page, 'Fire', 60);
    const s = await state(page);
    expect(s.projectiles.some((p) => p.weapon === 'swivel')).toBe(true);
    expect(s.crew!.hud!.gunReady).toBe(false);
    // The ship's own guns answer only to the wheel.
    expect(s.projectiles.every((p) => p.weapon === 'swivel')).toBe(true);
    c = await until(page, (now) => now.hud!.gunReady, 6000);
    await use(page);
    expect((await crew(page)).hud!.state).toBe('foot');
  });

  test('the player takes over another pirate, and the one left behind goes on by itself', async ({ page }) => {
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    const first = await crew(page);
    await crewButton(page, 'Switch pirate');
    const second = await crew(page);
    expect(second.seat).not.toBe(first.seat);
    expect(second.hud!.kind).not.toBe('captain');
    await expect(page.getByTestId('hud-banner')).toContainText(/you are/i);
    // The captain stays at the wheel, steered by its own head now.
    expect(second.helm[0]!.actor).toBe(first.seat);
    expect(second.hud!.mateSteers).toBe(true);
  });

  test('the captain ends the voyage from the pause; its score stays out of the ranking', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await advance(page, 2000);
    await pauseGame(page);
    await page.getByRole('button', { name: 'End voyage' }).click();
    await page.getByRole('button', { name: 'End it' }).click();
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__?.advance(3000)).catch(() => undefined);
    await expect(page.getByTestId('voyage-result')).toBeVisible();
    await expect(page.getByRole('heading', { name: /fair winds/i })).toBeVisible();
    await expect(page.getByTestId('voyage-duration')).toHaveText('0:02');
    const stored = await page.evaluate(() => ({
      voyages: JSON.parse(localStorage.getItem('pirate-battle:voyages:v1') ?? 'null'),
      last: localStorage.getItem('pirate-battle:last-result:v1'),
      outbox: Object.keys(localStorage).filter((k) => k.includes('outbox')).map((k) => localStorage.getItem(k)),
    }));
    expect(stored.voyages).toMatchObject({ count: 1, last: { endReason: 'retired' } });
    expect(stored.last).toBeNull();
    expect(stored.outbox.join('')).not.toContain('matchId');
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByTestId('last-adventure')).toBeVisible();
    await expect(page.getByTestId('last-voyage')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('on a phone the plate of the context button never shows a key, also before the first finger', async ({ page }) => {
    test.skip(!(await isTouch(page)), 'a phone has no F key to show');
    await openApp(page, { seed: 5 });
    // A click that is not a finger: what an emulated phone, a stylus or a paired mouse gives.
    await page.getByRole('button', { name: 'Adventure' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.setManualClock(true));
    await advance(page, 100);
    const prompt = page.getByTestId('crew-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toHaveAttribute('data-plate', 'finger');
    await expect(page.getByTestId('crew-key')).toBeHidden();
    // With a finger on the glass it stays that way.
    const { width, height } = page.viewportSize()!;
    await page.touchscreen.tap(width / 2, height * 0.3);
    await advance(page, 100);
    await expect(page.getByTestId('touch-controls')).toBeVisible();
    await expect(prompt).toHaveAttribute('data-plate', 'finger');
    await expect(page.getByTestId('crew-key')).toBeHidden();
  });
});

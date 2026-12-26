import { expect, test } from '@playwright/test';
import { crew, me, startVoyage, strike, until, use, walkTo } from './support/crew';
import { advance, collectConsoleErrors, openApp, state } from './support/game';

/** What it takes to open one hole (config.crew.hull.holeEvery). */
const HOLE = 22;
const hull = async (page: Parameters<typeof crew>[0]) => (await crew(page)).hull[0]!;

test.describe('Adventure: holes, water, planks and buckets', () => {
  test('a hard hit opens a hole: the alarm, the gauge, water that rises; the crew mends it and bails by itself', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await expect(page.getByTestId('crew-water')).toHaveCount(0);
    await strike(page, HOLE - 2);
    await advance(page, 100);
    expect((await hull(page)).holes).toHaveLength(0); // not hard enough yet
    await strike(page, 2);
    await advance(page, 100);
    expect((await hull(page)).holes.filter((h) => h.open)).toHaveLength(1);
    await expect(page.getByTestId('hud-banner')).toContainText('Hole in the hull!');
    await expect(page.getByTestId('crew-holes')).toHaveText('1');
    await expect(page.getByTestId('crew-lesson')).toContainText('hammer a plank');
    await advance(page, 3000);
    const early = (await hull(page)).water;
    expect(early).toBeGreaterThan(0.02);
    await expect(page.getByRole('meter', { name: 'Water in the hold' })).toHaveAttribute('aria-valuenow', String(Math.round(early * 100)));

    // The captain stays at the wheel: the carpenter comes after a moment.
    const c = await until(page, (now) => now.hull[0]!.holes.every((h) => !h.open), 30_000, 250);
    expect(c.hud!.state).toBe('helm');
    await expect(page.getByTestId('hud-banner')).toContainText('Hull patched');
    await expect(page.getByTestId('crew-holes')).toHaveCount(0);
    const patched = c.hull[0]!.water;
    await advance(page, 2000);
    expect((await hull(page)).water).toBeLessThanOrEqual(patched); // nothing comes in any more
    // The mates carry it out by the bucket until the hold is nearly dry.
    await strike(page, HOLE * 2);
    await until(page, (now) => now.carry.length > 0, 40_000, 250);
    await until(page, (now) => now.hull[0]!.holes.every((h) => !h.open) && now.hull[0]!.water < 0.16, 90_000, 500);
    expect((await state(page)).phase).toBe('running');
    expect(errors).toEqual([]);
  });

  test('the player hammers a plank over a hole with the context button, and can walk away half way', async ({ page }) => {
    await openApp(page, { seed: 5, query: 'mates=0' });
    await startVoyage(page);
    await use(page); // leave the wheel
    await advance(page, 1200);
    await strike(page, HOLE);
    await advance(page, 100);
    const hole = (await hull(page)).holes[0]!;
    await walkTo(page, hole.x, hole.z - Math.sign(hole.z) * 3);
    const prompt = page.getByTestId('crew-prompt');
    await expect(prompt).toContainText('Patch the hole');
    expect((await crew(page)).hud!.use).toBe('patch');
    await expect.poll(async () => (await prompt.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await use(page);
    await advance(page, 900);
    let c = await crew(page);
    expect(c.tasks).toEqual([{ actor: c.seat, what: 'patch' }]);
    const half = c.hull[0]!.holes[0]!.work;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(1);
    const spot = await me(page);
    // Walking lets go of the hammer; what is nailed on stays.
    await walkTo(page, spot.x + 6, spot.z - Math.sign(hole.z) * 1, 2.5);
    c = await crew(page);
    expect(c.tasks).toEqual([]);
    expect(c.hull[0]!.holes[0]).toMatchObject({ open: true, work: half });

    await walkTo(page, hole.x, hole.z - Math.sign(hole.z) * 3);
    await use(page);
    c = await until(page, (now) => !now.hull[0]!.holes[0]!.open, 6000, 100);
    await expect(page.getByTestId('hud-banner')).toContainText('Hull patched');
    const level = c.hull[0]!.water;
    await advance(page, 1500);
    expect((await hull(page)).water).toBe(level);
    expect((await crew(page)).hud!.use).not.toBe('patch');
  });

  test('a bucket filled at the hatch and emptied over the rail takes the water out of the ship', async ({ page }) => {
    await openApp(page, { seed: 5, query: 'mates=0&playerHp=1000' });
    await startVoyage(page);
    await use(page);
    await advance(page, 1200);
    // Three holes for a few seconds, then nothing: there is water aboard and no hammer in this test.
    await strike(page, HOLE);
    const hole = (await hull(page)).holes[0]!;
    await walkTo(page, hole.x, hole.z - Math.sign(hole.z) * 3);
    await use(page);
    await until(page, (now) => !now.hull[0]!.holes[0]!.open, 8000, 100);
    const full = (await hull(page)).water;
    expect(full).toBeGreaterThan(0.04);

    await walkTo(page, 5, 0, 2);
    await expect(page.getByTestId('crew-prompt')).toContainText('Fill the bucket');
    await use(page);
    let c = await until(page, (now) => now.carry.includes(now.seat), 3000, 100);
    expect(c.hud!.carry).toBe(true);
    const scooped = c.hull[0]!.water;
    expect(full - scooped).toBeGreaterThan(0.025); // a bucketful, as the snapshot rounds it
    await expect(page.getByTestId('crew-lesson')).toContainText('empty it over the rail');

    // To the rail, looking out.
    await walkTo(page, 2, 13.5, 1.5);
    await expect(page.getByTestId('crew-prompt')).toContainText('Empty the bucket');
    await use(page);
    await advance(page, 700);
    c = await crew(page);
    expect(c.carry).toEqual([]);
    expect(c.hud!.carry).toBe(false);
    // Over the side: none of it ran back into the hold.
    expect(c.hull[0]!.water).toBeCloseTo(scooped, 5);
    const events = await page.evaluate(() => (window.__PIRATE_BATTLE_TEST__!.events() as Array<{ type: string; what?: string }>).flatMap((e) => (e.type === 'pirate' ? [e.what] : [])));
    expect(events).toEqual(expect.arrayContaining(['scoop', 'throw']));
    expect(events).not.toContain('pour');
  });

  test('a hold that fills sinks the ship, whatever is left of her hull, and the result says why', async ({ page }) => {
    await openApp(page, { seed: 5, query: 'mates=0&playerHp=1000' });
    await startVoyage(page);
    await strike(page, HOLE * 5);
    await advance(page, 200);
    expect((await hull(page)).holes.filter((h) => h.open)).toHaveLength(5);
    await expect(page.getByTestId('crew-holes')).toHaveText('5');
    let s = await state(page);
    for (let t = 0; t < 40_000 && s.phase !== 'ended'; t += 500) {
      await advance(page, 500);
      s = await state(page);
    }
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('destroyed');
    expect(s.player.hp).toBe(0);
    expect(s.crew!.hull[0]!.water).toBe(1);
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__?.advance(4000)).catch(() => undefined);
    await expect(page.getByTestId('voyage-result')).toBeVisible();
    await expect(page.getByTestId('voyage-result')).toContainText('The hold filled with water.');
  });
});

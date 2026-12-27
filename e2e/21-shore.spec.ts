import { expect, test, type Page } from '@playwright/test';
import { crew, layOff, me, seaTo, startVoyage, until, use, walkTo } from './support/crew';
import { advance, collectConsoleErrors, events, openApp, state, takeCard } from './support/game';

/** Pictures for the eye, when a folder is named: SHORE_SHOTS=/some/dir. */
const shot = async (page: Page, name: string) => {
  const dir = process.env.SHORE_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${test.info().project.name}-${name}.png` });
};

const CAPSTAN = [17, 4.6] as const;
const PLANK = [25.5, 11.5] as const;
const LADDER = [-4, 15] as const;
const HATCH = [8, 0] as const;

/** The plate names what the context button does, with an icon, big enough for a thumb. */
async function offered(page: Page, what: string, text: string) {
  await until(page, (c) => c.hud?.use === what, 3000);
  const prompt = page.getByTestId('crew-prompt');
  await expect(prompt).toHaveAttribute('data-use', what);
  await expect(prompt).toContainText(text);
  await expect.poll(async () => (await prompt.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

async function anchorOffTheBeach(page: Page) {
  await openApp(page, { seed: 5 });
  await startVoyage(page);
  await layOff(page);
  await use(page); // lets go of the wheel
  await walkTo(page, ...CAPSTAN);
  await offered(page, 'capstan', 'Drop anchor');
  await use(page);
  expect((await crew(page)).anchored).toBe(true);
}

test.describe('Adventure: going ashore', () => {
  test('anchor, plank, dig, carry the chest back and stow it in the hold', async ({ page }) => {
    test.slow();
    const errors = collectConsoleErrors(page);
    await anchorOffTheBeach(page);
    await shot(page, 'anchored');
    const before = (await state(page)).score;

    await walkTo(page, ...PLANK);
    await offered(page, 'plank', 'Cross the plank');
    await use(page);
    await advance(page, 1200);
    expect((await me(page)).mode).toBe('cross');
    await shot(page, 'plank');
    await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.mode === 'walk' && c.actors.find((a) => a.id === c.seat)!.ship === 0, 12_000);

    const chest = (await crew(page)).loot.find((l) => l.state === 'buried')!;
    await seaTo(page, chest.x, chest.y, 2.5);
    await shot(page, 'island');
    await offered(page, 'dig', 'Dig');
    await use(page);
    await advance(page, 900);
    await shot(page, 'dig');
    await until(page, (c) => c.loot.find((l) => l.id === chest.id)!.state === 'ground', 6000);
    expect((await events(page)).some((e) => e.type === 'pirate' && e.what === 'found')).toBe(true);
    await offered(page, 'lift', 'Pick up the chest');
    await use(page);
    await until(page, (c) => c.loot.find((l) => l.id === chest.id)!.state === 'hauled', 3000);
    await expect(page.getByTestId('crew-lesson')).toContainText('hatch');

    // Back the way it came: the foot of the plank is on the beach.
    const foot = (await crew(page)).planks[0]!;
    await seaTo(page, foot.x, foot.y, 12);
    await shot(page, 'haul');
    await seaTo(page, foot.x, foot.y, 2.5);
    await offered(page, 'plank', 'Cross the plank');
    await use(page);
    await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.ship !== 0 && c.actors.find((a) => a.id === c.seat)!.mode === 'walk', 12_000);
    await walkTo(page, ...HATCH, 5);
    await offered(page, 'stow', 'Stow in the hold');
    await use(page);
    const c = await crew(page);
    expect(c.stowed).toBe(1);
    expect(c.loot.find((l) => l.id === chest.id)!.state).toBe('stowed');
    expect((await state(page)).score).toBeGreaterThanOrEqual(before + 400);
    await shot(page, 'stowed');
    // A chest in the hold is a treasure: one of three cards.
    await takeCard(page, 0);

    await walkTo(page, ...CAPSTAN);
    await offered(page, 'weigh', 'Weigh anchor');
    await use(page);
    expect((await crew(page)).anchored).toBe(false);
    expect(errors).toEqual([]);
  });

  test('the canoe goes down the side, is paddled onto the sand and back to the ladder', async ({ page }) => {
    test.slow();
    const errors = collectConsoleErrors(page);
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    // Too far for a plank: this is what the canoe is for.
    await layOff(page, 110);
    await use(page);
    await walkTo(page, ...CAPSTAN);
    await use(page);
    await walkTo(page, ...LADDER);
    await offered(page, 'launch', 'Lower the canoe');
    await use(page);
    let c = await crew(page);
    expect(c.hud?.state).toBe('row');
    expect(c.boat).toMatchObject({ afloat: true, rower: c.seat });
    await expect(page.getByTestId('crew-lesson')).toBeVisible();

    const chest = c.loot.find((l) => l.state === 'buried')!;
    const from = c.boat;
    await seaTo(page, chest.beach.x, chest.beach.y, 40, 60).catch(() => undefined);
    await shot(page, 'row');
    await until(page, (now) => now.boat.beached || Math.hypot(now.boat.x - from.x, now.boat.y - from.y) > 30, 500);
    for (let i = 0; i < 120 && !(await crew(page)).boat.beached; i++) await seaTo(page, chest.beach.x, chest.beach.y, 0, 1).catch(() => undefined);
    c = await crew(page);
    expect(c.boat.beached).toBe(true);
    expect((await events(page)).some((e) => e.type === 'pirate' && e.what === 'stroke')).toBe(true);
    await offered(page, 'ashore', 'Get out of the canoe');
    await use(page);
    await until(page, (now) => now.actors.find((a) => a.id === now.seat)!.mode === 'walk', 3000);
    await shot(page, 'beached');
    expect((await crew(page)).boat).toMatchObject({ afloat: true, rower: 0 });

    await offered(page, 'embark', 'Get in the canoe');
    await use(page);
    expect((await crew(page)).hud?.state).toBe('row');
    // Home: to the ladder she was lowered from.
    for (let i = 0; i < 200 && (await crew(page)).hud?.use !== 'ladder'; i++) await seaTo(page, from.x, from.y, 0, 1).catch(() => undefined);
    await offered(page, 'ladder', 'Climb aboard');
    await use(page);
    c = await until(page, (now) => now.actors.find((a) => a.id === now.seat)!.ship !== 0 && now.actors.find((a) => a.id === now.seat)!.mode === 'walk', 6000);
    expect(c.boat.afloat).toBe(false);
    expect(errors).toEqual([]);
  });
});

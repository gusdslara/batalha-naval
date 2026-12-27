import { expect, test, type Page } from '@playwright/test';
import { crew, crewButton, fightButton, seaTo, startVoyage, until, use, walkTo } from './support/crew';
import { advance, collectConsoleErrors, events, isTouch, openApp, state, takeCard } from './support/game';

const shot = async (page: Page, name: string) => {
  const dir = process.env.SHORE_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${test.info().project.name}-${name}.png` });
};

const pirates = async (page: Page, what: string) => (await events(page)).filter((e) => e.type === 'pirate' && e.what === what).length;
const meet = (page: Page, kind: 'shooter' | 'chaser', boards = false) => page.evaluate(([k, b]) => window.__PIRATE_BATTLE_TEST__!.meet(k as 'shooter' | 'chaser', b as boolean), [kind, boards] as const);

/** A sloop alongside, grapnels over from the wheel with the device's own button, and the wait until she is hauled in. */
async function lashed(page: Page) {
  await openApp(page, { seed: 5 });
  await startVoyage(page);
  const prize = await meet(page, 'shooter');
  await advance(page, 100);
  const plate = page.getByTestId('crew-grapple');
  await expect(plate).toBeVisible();
  await expect(plate).toHaveAttribute('data-grapple', 'throw');
  if (await isTouch(page)) {
    // (Once it has popped in.)
    await expect.poll(async () => (await plate.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await plate.tap();
  } else {
    await page.keyboard.down('KeyG');
    await advance(page, 50);
    await page.keyboard.up('KeyG');
  }
  await advance(page, 100);
  await until(page, (c) => c.links[0]?.taut === true, 15_000);
  await expect(plate).toHaveAttribute('data-grapple', 'release');
  await shot(page, 'grappled');
  // Off the wheel.
  await use(page);
  await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.mode === 'walk', 3000);
  return prize;
}

const mine = async (page: Page) => {
  const c = await crew(page);
  return c.actors.find((a) => a.id === c.seat)!;
};

test.describe('Adventure: boarding', () => {
  test('grapnels, across on the line, her crew beaten, her hold plundered and her seacocks opened', async ({ page }) => {
    test.slow();
    const errors = collectConsoleErrors(page);
    const prize = await lashed(page);
    expect(await pirates(page, 'grapple')).toBe(1);
    await shot(page, 'lashed');

    // To the end of a line at our rail, and over hand over hand.
    const rope = (await crew(page)).links[0]!.ropes[0]!;
    for (let i = 0; i < 80 && (await crew(page)).hud?.use !== 'rope'; i++) await seaTo(page, rope.ours.x, rope.ours.y, 0, 1).catch(() => undefined);
    expect((await crew(page)).hud?.use).toBe('rope');
    await expect(page.getByTestId('crew-prompt')).toContainText('Cross on the rope');
    await use(page);
    await advance(page, 1500);
    expect((await mine(page)).mode).toBe('cross');
    await shot(page, 'rope');
    await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.ship === prize, 15_000);
    expect(await pirates(page, 'boarded')).toBeGreaterThanOrEqual(1);
    await shot(page, 'aboard');

    // Her crew does not hand her over.
    let cuts = 0;
    for (let i = 0; i < 500; i++) {
      const c = await crew(page);
      const at = c.actors.find((a) => a.id === c.seat)!;
      if (c.links.length === 0 || c.links[0]!.cleared) break;
      if (at.mode === 'away' || at.ship !== prize) {
        // Knocked into the sea or sent home: back to the line.
        if (at.mode === 'walk' && at.ship !== 0) {
          for (let k = 0; k < 80 && (await crew(page)).hud?.use !== 'rope'; k++) await seaTo(page, rope.ours.x, rope.ours.y, 0, 1).catch(() => undefined);
          await use(page);
        }
        await advance(page, 500);
        continue;
      }
      const foe = c.foes.filter((f) => f.team === prize).map((f) => ({ ...f, far: Math.hypot(f.sea.x - at.sea.x, f.sea.y - at.sea.y) })).sort((a, b) => a.far - b.far)[0];
      if (!foe) break;
      if (foe.far > 7) await seaTo(page, foe.sea.x, foe.sea.y, 0, 1).catch(() => undefined);
      else {
        await fightButton(page, 'Strike', 100);
        await advance(page, 150);
        if (++cuts === 2) await shot(page, 'deckfight');
      }
    }
    const won = (await crew(page)).links[0]!;
    expect(won.cleared).toBe(true);
    expect(await pirates(page, 'beaten')).toBe(2);
    if ((await mine(page)).ship !== prize) {
      for (let k = 0; k < 80 && (await crew(page)).hud?.use !== 'rope'; k++) await seaTo(page, rope.ours.x, rope.ours.y, 0, 1).catch(() => undefined);
      await use(page);
      await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.ship === prize, 15_000);
    }

    // The hold pays once, with a treasure card.
    const before = (await state(page)).score;
    for (let i = 0; i < 120 && (await crew(page)).hud?.use !== 'plunder'; i++) await seaTo(page, won.hatch.x, won.hatch.y, 0, 1).catch(() => undefined);
    await expect(page.getByTestId('crew-prompt')).toContainText('Plunder the hold');
    await shot(page, 'plunder');
    await use(page);
    await takeCard(page, 0);
    expect((await state(page)).score).toBeGreaterThanOrEqual(before + 250);
    expect(await pirates(page, 'plunder')).toBe(1);

    // And down she goes, counted as ours.
    await until(page, (c) => c.hud?.use === 'scuttle', 3000);
    await expect(page.getByTestId('crew-prompt')).toContainText('Scuttle the ship');
    await use(page);
    await advance(page, 500);
    expect(await pirates(page, 'scuttle')).toBe(1);
    expect((await crew(page)).links).toEqual([]);
    expect((await state(page)).enemies.filter((e) => e.id === prize && e.alive)).toEqual([]);
    // The swim home is the ordinary one.
    await until(page, (c) => ['swim', 'climb', 'walk', 'air'].includes(c.actors.find((a) => a.id === c.seat)!.mode), 5000);
    await shot(page, 'scuttled');
    expect(errors).toEqual([]);
  });

  test('a swing from her masthead: let go over her deck and land on it', async ({ page }) => {
    test.slow();
    const prize = await lashed(page);
    await walkTo(page, -8, 5, 2.5);
    await until(page, (c) => c.hud?.use === 'swing', 3000);
    await expect(page.getByTestId('crew-prompt')).toContainText('Swing across');
    await use(page);
    expect(await pirates(page, 'swing')).toBe(1);
    await expect(page.getByTestId('crew-lesson')).toBeVisible();
    await advance(page, 300);
    await shot(page, 'swing');
    for (let i = 0; i < 80; i++) {
      const at = await mine(page);
      if (!at.swing || at.swing.over) break;
      await advance(page, 50);
    }
    expect((await mine(page)).swing?.over).toBe(true);
    await advance(page, 100);
    await crewButton(page, 'Jump', 80);
    await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.mode === 'walk', 5000);
    expect((await mine(page)).ship).toBe(prize);
    expect(await pirates(page, 'release')).toBe(1);
    expect(await pirates(page, 'flop')).toBe(0);
    await shot(page, 'swung');
  });

  test('boarders: a chaser throws her lines, the alarm goes up, and cutting both at our rail sets her adrift', async ({ page }) => {
    test.slow();
    await openApp(page, { seed: 5 });
    await startVoyage(page);
    await meet(page, 'chaser', true);
    await advance(page, 200);
    await expect(page.getByTestId('hud-banner')).toContainText('Boarders');
    await until(page, (c) => c.links[0]?.taut === true, 15_000);
    expect((await crew(page)).links[0]!.by).toBe('them');
    await use(page);
    await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.mode === 'walk', 3000);
    for (const index of [0, 1]) {
      const rope = (await crew(page)).links[0]!.ropes[index]!;
      for (let i = 0; i < 120 && (await crew(page)).hud?.use !== 'cut'; i++) {
        if ((await mine(page)).mode === 'away') await advance(page, 500);
        else await seaTo(page, rope.ours.x, rope.ours.y, 0, 1).catch(() => undefined);
      }
      await expect(page.getByTestId('crew-prompt')).toContainText('Cut the rope');
      if (index === 0) await shot(page, 'boarders');
      await use(page);
    }
    await advance(page, 200);
    expect(await pirates(page, 'cutrope')).toBe(2);
    expect((await crew(page)).links).toEqual([]);
    expect(await pirates(page, 'adrift')).toBe(1);
  });
});

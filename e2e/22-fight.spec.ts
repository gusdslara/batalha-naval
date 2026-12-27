import { expect, test, type Page } from '@playwright/test';
import { crew, fightButton, layOff, me, seaTo, startVoyage, until, use, walkTo } from './support/crew';
import { advance, collectConsoleErrors, events, isTouch, openApp, state } from './support/game';

const shot = async (page: Page, name: string) => {
  const dir = process.env.SHORE_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${test.info().project.name}-${name}.png` });
};

/** How many strides one call of seaTo takes: a stick points straight at the goal, so it needs a few to find its way round a rock; keys slide along it. */
const STEPS = () => (test.info().project.name === 'desktop-chromium' ? 1 : 5);

const pirates = async (page: Page, what: string) => (await events(page)).filter((e) => e.type === 'pirate' && e.what === what).length;

/** Anchors off the beach of the first chest, with its guards at their posts, and walks down the plank. */
async function landAmongGuards(page: Page) {
  await openApp(page, { seed: 5 });
  await startVoyage(page);
  await layOff(page, 46, true);
  await use(page);
  await walkTo(page, 17, 4.6);
  await use(page);
  await walkTo(page, 25.5, 11.5);
  await until(page, (c) => c.hud?.use === 'plank', 3000);
  await use(page);
  await until(page, (c) => c.actors.find((a) => a.id === c.seat)!.mode === 'walk' && c.actors.find((a) => a.id === c.seat)!.ship === 0, 12_000);
}

/** The guards of the chest the ship lies off: every island has its own. */
const guards = async (page: Page) => {
  const c = await crew(page);
  const chest = c.loot[0]!;
  return c.foes.filter((f) => Math.hypot(f.sea.x - chest.x, f.sea.y - chest.y) < 160);
};

const nearest = async (page: Page) => {
  const c = await crew(page);
  const at = c.actors.find((a) => a.id === c.seat)!.sea;
  return (await guards(page)).map((f) => ({ ...f, far: Math.hypot(f.sea.x - at.x, f.sea.y - at.y) })).sort((a, b) => a.far - b.far)[0] ?? null;
};

test.describe('Adventure: cutlass and pistol', () => {
  test('skeletons guard the chest: the pistol opens the fight, the cutlass ends it, and the plate shows what it cost', async ({ page }) => {
    test.slow();
    const errors = collectConsoleErrors(page);
    await landAmongGuards(page);
    const c0 = await crew(page);
    expect((await guards(page)).length).toBe(2);
    const chest = c0.loot.find((l) => l.state === 'buried')!;
    const before = (await state(page)).score;

    // Towards the chest until they have seen him.
    // (The lesson of the fight stays for nine seconds of the wall clock, and a loaded machine walks slowly: it is looked for on the way.)
    const lesson = page.getByTestId('crew-lesson');
    let taught = false;
    for (let i = 0; i < 600; i++) {
      const danger = (await crew(page)).hud?.danger;
      taught ||= !!danger && (await lesson.isVisible()) && /block|blocks/i.test((await lesson.textContent()) ?? '');
      if (danger && taught) break;
      await seaTo(page, chest.x, chest.y, 0, danger ? 1 : STEPS()).catch(() => undefined);
    }
    expect(taught, 'the lesson of the fight never showed').toBe(true);
    await expect(page.getByTestId('crew-hp')).toBeVisible();
    if (await isTouch(page)) {
      for (const name of ['Strike', 'Block', 'Pistol', 'Dodge']) {
        const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
    }
    await shot(page, 'guards');

    // One ball, levelled slowly; then it has to be loaded again.
    let foe = (await nearest(page))!;
    for (let i = 0; i < 40 && foe.far > 45; i++) {
      await seaTo(page, foe.sea.x, foe.sea.y, 0, STEPS()).catch(() => undefined);
      foe = (await nearest(page))!;
    }
    await seaTo(page, foe.sea.x, foe.sea.y, 0, STEPS()).catch(() => undefined);
    await fightButton(page, 'Pistol', 100);
    await advance(page, 500);
    await shot(page, 'pistol');
    expect(await pirates(page, 'shot')).toBe(1);
    expect((await me(page)).loaded).toBe(false);
    await fightButton(page, 'Pistol', 100);
    await advance(page, 300);
    expect(await pirates(page, 'shot')).toBe(1);

    // Steel for the rest.
    let cuts = 0;
    for (let i = 0; i < 400; i++) {
      const next = await nearest(page);
      if (!next) break;
      if ((await me(page)).mode === 'away') {
        await advance(page, 500);
        continue;
      }
      if (next.far > 7) await seaTo(page, next.sea.x, next.sea.y, 0, STEPS()).catch(() => undefined);
      else {
        await fightButton(page, 'Strike', 100);
        await advance(page, 150);
        if (++cuts === 2) await shot(page, 'cutlass');
      }
    }
    expect((await guards(page)).length).toBe(0);
    expect(await pirates(page, 'slash')).toBeGreaterThan(2);
    expect(await pirates(page, 'beaten')).toBe(2);
    expect((await state(page)).score).toBeGreaterThanOrEqual(before + 120);
    await shot(page, 'beaten');
    expect(errors).toEqual([]);
  });

  test('a blade held up stops their cuts, and a dodge gets out of the way', async ({ page }) => {
    test.slow();
    await landAmongGuards(page);
    const chest = (await crew(page)).loot.find((l) => l.state === 'buried')!;
    for (let i = 0; i < 300 && ((await nearest(page))?.far ?? 99) > 12; i++) await seaTo(page, chest.x, chest.y, 0, STEPS()).catch(() => undefined);
    // Face them and keep the blade up while they hack at it.
    // (A finger goes down on Block again whenever the fight buttons come back; a key simply stays down.)
    const touch = await isTouch(page);
    const hp = (await me(page)).hp;
    if (!touch) await page.keyboard.down('KeyL');
    for (let i = 0; i < 120 && (await pirates(page, 'block')) + (await pirates(page, 'parry')) === 0; i++) {
      const foe = await nearest(page);
      if (foe && foe.far > 6) await seaTo(page, foe.sea.x, foe.sea.y, 0, STEPS()).catch(() => undefined);
      else if (touch && (await crew(page)).hud?.danger) await fightButton(page, 'Block', 600);
      else await advance(page, 200);
    }
    await shot(page, 'block');
    expect((await pirates(page, 'block')) + (await pirates(page, 'parry'))).toBeGreaterThan(0);
    if (!touch) await page.keyboard.up('KeyL');
    expect((await me(page)).hp).toBeLessThanOrEqual(hp);

    const from = (await me(page)).sea;
    await fightButton(page, 'Dodge', 60);
    await advance(page, 300);
    expect(await pirates(page, 'dodge')).toBe(1);
    const to = (await me(page)).sea;
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(6);
  });
});

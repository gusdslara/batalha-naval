import { expect, test, type Page } from '@playwright/test';
import { advance, aimAt, collectConsoleErrors, events, islandDistance, openApp, pauseGame, press, release, startMatch, state, takeCard, tap } from './support/game';
import { createLand } from '../src/game/simulation/terrain';

type Island = Awaited<ReturnType<typeof state>>['config']['arena']['islands'][number];
const middle = (i: Island) => [i.x + i.width / 2, i.y + i.height / 2] as const;

/** Sails up to the nearest island of the seed and waits off its beach, bow to the land. */
async function approach(page: Page, seed: number, kind: string, reach = 80) {
  await openApp(page, { seed, sessionTimeSec: 120, spawnIntervalSec: 10, query: 'playerHp=9999' });
  await startMatch(page);
  const s = await state(page);
  const far = (i: Island) => islandDistance(s.player.x, s.player.y, i);
  const island = s.config.arena.islands.filter((i) => i.kind === kind).sort((a, b) => far(a) - far(b))[0]!;
  await aimAt(page, ...middle(island), 0.03);
  await press(page, 'KeyW');
  for (let i = 0; i < 80; i++) {
    await advance(page, 100);
    const { player } = await state(page);
    if (islandDistance(player.x, player.y, island) < reach) break;
  }
  await release(page, 'KeyW');
  await advance(page, 700);
  return { island, index: s.config.arena.islands.indexOf(island) };
}

/** One ball from the bow, at the middle of the island unless told otherwise; how deep over land it was seen flying. */
async function shoot(page: Page, island: Island, at: readonly [number, number] = middle(island)) {
  if ((await state(page)).choice) await takeCard(page);
  await aimAt(page, ...at, 0.02);
  await tap(page, 'Space');
  let deepest = 0;
  for (let i = 0; i < 16; i++) {
    await advance(page, 50);
    const { projectiles } = await state(page);
    for (const p of projectiles) if (p.owner === 'player') deepest = Math.max(deepest, -islandDistance(p.x, p.y, island));
  }
  return deepest;
}

const picture = (page: Page) => page.screenshot({ animations: 'disabled' });

/** Share of the pixels of two pictures that clearly differ. */
const difference = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(async ([one, two]) => {
    const pixels = async (data: string) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      g.drawImage(image, 0, 0);
      return g.getImageData(0, 0, image.width, image.height).data;
    };
    const [p, q] = [await pixels(one!), await pixels(two!)];
    let changed = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i]! - q[i]!) + Math.abs(p[i + 1]! - q[i + 1]!) + Math.abs(p[i + 2]! - q[i + 2]!) > 90) changed += 1;
    return changed / (p.length / 4);
  }, [a.toString('base64'), b.toString('base64')]);

test.describe('17 · Islands: shots over the beach, against the rock, and what they break', () => {
  test.use({ reducedMotion: 'reduce' }); // the clay holds its pose: what changes in the picture was changed by the shots

  test('a ball flies over the beach, stops at the rock and leaves a hole that can be seen', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const { island, index } = await approach(page, 2, 'arches');
    const before = await picture(page);
    const deepest = await shoot(page, island);
    expect(deepest).toBeGreaterThan(15); // seen in the air over the sand
    const impacts = (await events(page)).filter((e) => e.type === 'islandImpact' && e.byPlayer !== false);
    expect(impacts.length).toBeGreaterThan(0);
    for (const hit of impacts) expect(islandDistance(hit.x, hit.y, island)).toBeLessThan(-20); // not at the water's edge
    for (let i = 0; i < 5; i++) await shoot(page, island);
    const { land } = await state(page);
    expect(land[index]!.craters).toBeGreaterThan(0);
    // Once the worker has modelled the broken ground, the picture shows it.
    await expect
      .poll(async () => {
        await advance(page, 50);
        return difference(page, before, await picture(page));
      }, { timeout: 60_000 })
      .toBeGreaterThan(0.004);
    expect(errors).toEqual([]);
  });

  test('a palm falls, and the next balls fly over the low land into the sea behind it', async ({ page }) => {
    test.setTimeout(180_000);
    const { island, index } = await approach(page, 10, 'atoll');
    // The rules themselves say where the palms stand: the nearest one, off the beach in front of the bow.
    const { player, config } = await state(page);
    const palms = createLand(config.arena)[index]!.things.filter((t) => t.type === 'palm');
    const palm = palms.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]!;
    for (let i = 0; i < 8 && !(await state(page)).land[index]!.broken.length; i++) await shoot(page, island, [palm.x, palm.y]);
    expect((await state(page)).land[index]!.broken).toContainEqual(expect.objectContaining({ type: 'palm', stage: 1 }));
    const hitsHere = async () => (await events(page)).filter((e) => e.type === 'islandImpact' && Math.hypot(e.x - palm.x, e.y - palm.y) < 30).length;
    const stopped = await hitsHere();
    expect(stopped).toBeGreaterThan(0);
    const deepest = await shoot(page, island, [palm.x, palm.y]);
    expect(deepest).toBeGreaterThan(-islandDistance(palm.x, palm.y, island)); // it flew on, past where the palm stood
    expect(await hitsHere()).toBe(stopped);
  });

  test('a wreck on the beach breaks up and gives what it hid', async ({ page }) => {
    test.setTimeout(180_000);
    const { island, index } = await approach(page, 11, 'wreck');
    const plundered = async () => (await events(page)).filter((e) => e.type === 'plundered').length;
    for (let i = 0; i < 16 && (await plundered()) === 0; i++) await shoot(page, island);
    expect(await plundered()).toBeGreaterThan(0);
    const hulk = (await state(page)).land[index]!.broken.find((t) => t.type === 'hulk');
    expect(hulk?.stage).toBeGreaterThan(0);
  });

  test('a new match finds every island whole again', async ({ page }) => {
    test.setTimeout(180_000);
    const { island, index } = await approach(page, 11, 'wreck');
    for (let i = 0; i < 6; i++) await shoot(page, island);
    expect((await state(page)).land[index]!.broken.length + (await state(page)).land[index]!.craters).toBeGreaterThan(0);
    if ((await state(page)).choice) await takeCard(page);
    await pauseGame(page);
    await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: /restart/i }).click();
    await expect.poll(async () => (await state(page))?.elapsedMs ?? Infinity).toBeLessThan(500);
    const { land } = await state(page);
    expect(land.every((l) => l.craters === 0 && l.broken.length === 0)).toBe(true);
  });
});

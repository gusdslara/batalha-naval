import { expect, test, type Page } from '@playwright/test';
import { advance, collectConsoleErrors, events, isTouch, openApp, openLog, playWithBot, press, release, startMatch, state, takeCard } from './support/game';

/** Plays until the first card is on the table. The sturdy hull only keeps the bot afloat. */
async function untilCards(page: Page) {
  await openApp(page, { seed: 21, sessionTimeSec: 120, spawnIntervalSec: 2, query: 'playerHp=2000' });
  await startMatch(page);
  let s = await state(page);
  for (let i = 0; i < 60 && !s.choice && s.phase === 'running'; i++) s = await playWithBot(page, 1000, (now) => now.choice !== null);
  expect(s.choice).not.toBeNull();
  await expect(page.getByTestId('choice')).toBeVisible();
  return s;
}

test.describe('16 · Dash, levels, cards and the captain’s log', () => {
  test('the dash is a burst of speed that has to be ready', async ({ page }) => {
    await openApp(page, { seed: 11, spawnIntervalSec: 10 });
    await startMatch(page);
    await press(page, 'KeyW');
    await advance(page, 1500);
    const cruise = (await state(page)).player.speed;
    await press(page, 'ShiftLeft');
    await advance(page, 200);
    await release(page, 'ShiftLeft');
    let s = await state(page);
    expect(s.player.speed).toBeGreaterThan(cruise * 1.5);
    expect(s.ability.cooldown).toBeGreaterThan(3);
    if (await isTouch(page)) await expect(page.locator('button[data-control="ability"]')).toHaveAttribute('data-ready', 'false');
    else await expect(page.getByRole('listitem', { name: /Dash \(Shift\): reloading/ })).toBeVisible();
    await advance(page, 1500);
    s = await state(page);
    expect(s.player.speed).toBeLessThan(cruise * 1.1);
    await press(page, 'ShiftLeft'); // too soon
    await advance(page, 200);
    await release(page, 'ShiftLeft');
    await release(page, 'KeyW');
    expect((await events(page)).filter((e) => e.type === 'dashed')).toHaveLength(1);
  });

  test('a level stops the sea until a card is taken, and the card changes the ship', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectConsoleErrors(page);
    const before = await untilCards(page);
    const dialog = page.getByRole('dialog', { name: 'Choose an upgrade' });
    await expect(dialog.getByRole('button')).toHaveCount(3);
    await advance(page, 3000);
    const still = await state(page);
    expect(still.tick).toBe(before.tick);
    expect(still.player).toEqual(before.player);
    expect(still.enemies).toEqual(before.enemies);

    const id = before.choice!.options[1]!;
    await takeCard(page, 1);
    await expect(dialog).toBeHidden();
    const after = await state(page);
    expect(after.choice).toBeNull();
    expect(after.upgrades[id as keyof typeof after.upgrades]).toBe(1);
    expect(after.level).toBe(1);
    await expect(page.getByTestId('hud-level')).toContainText('Level 1');
    await advance(page, 500);
    expect((await state(page)).tick).toBeGreaterThan(before.tick);
    expect(errors).toEqual([]);
  });

  test('with the cards on the table, the match can be paused and the cards are still there', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Escape is a key; on a phone the cards themselves are the pause');
    test.setTimeout(240_000);
    const { choice } = await untilCards(page);
    await page.keyboard.press('ArrowRight');
    const cards = page.getByTestId('choice').getByRole('button');
    await expect(cards.nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    const paused = page.getByRole('dialog', { name: 'Paused' });
    await expect(paused).toBeVisible();
    await expect(paused.getByRole('list', { name: 'Orders of the day' }).getByRole('listitem')).toHaveCount(3);
    await paused.getByRole('button', { name: 'Resume' }).click();
    await expect(cards).toHaveCount(3);
    expect((await state(page)).choice!.options).toEqual(choice!.options);
  });

  test('a finished match goes into the captain’s log and earns feats', async ({ page }) => {
    test.setTimeout(300_000);
    await openApp(page, { seed: 21, sessionTimeSec: 60, spawnIntervalSec: 2 });
    await expect(page.getByTestId('captain-rank')).toHaveCount(0);
    await startMatch(page);
    // One sinking is enough; the rest of the match belongs to the enemy.
    await playWithBot(page, 60_000, (s) => s.kills.chaser + s.kills.shooter + s.kills.sloop > 0);
    for (let i = 0; i < 90 && (await state(page)).phase === 'running'; i++) {
      if ((await state(page)).choice) await takeCard(page);
      await advance(page, 1000);
    }
    await page.evaluate(() => window.__PIRATE_BATTLE_TEST__!.advance(3000));
    const news = page.getByTestId('result-news');
    await expect(news).toContainText('First sinking');
    await expect(news).toContainText('New best for this setup!');
    await expect(page.getByTestId('record-status')).toContainText('Saved'); // the server took the record as true
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByTestId('captain-rank')).toBeVisible();
    await openLog(page, 'Ranking');
    await page.getByRole('tab', { name: 'Feats' }).click();
    await expect(page.getByTestId('feats-note')).toContainText('of 14 feats');
    await expect(page.getByRole('listitem').filter({ hasText: 'First sinking' })).toContainText('(done)');
  });
});

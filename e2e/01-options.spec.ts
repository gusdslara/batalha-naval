import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch, state } from './support/game';

test.describe('1 · Options: navigation, validation and persistence', () => {
  test('the menu and the browser tab carry the same name', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Arrr!', exact: true })).toBeVisible();
    await expect(page).toHaveTitle('Arrr!');
  });

  test('validates, saves, persists after refresh and snapshots into the next match', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Options' }).click();
    await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();

    const session = page.getByLabel('Game session time');
    const spawn = page.getByLabel('Enemy spawn time');
    await session.fill('30');
    await spawn.fill('0');
    await page.getByLabel('Captain name').fill('X');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Session time must be between 60 and 180 seconds.')).toBeVisible();
    await expect(page.getByText('Spawn time must be between 1 and 10 seconds.')).toBeVisible();
    await expect(page.getByText(/Captain name must be/)).toBeVisible();
    await expect(session).toHaveAttribute('aria-invalid', 'true');
    await expect(session).toBeFocused(); // focus moves to the first invalid field

    await session.fill('90');
    await spawn.fill('2.5');
    await page.getByLabel('Captain name').fill('Grace');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Options saved.' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible(); // screen restored
    await expect(page.getByLabel('Game session time')).toHaveValue('90');
    await expect(page.getByLabel('Enemy spawn time')).toHaveValue('2.5');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText('Ahoy, Grace')).toBeVisible();

    await startMatch(page);
    const s = await state(page);
    expect(s.config.sessionTimeSec).toBe(90);
    expect(s.config.spawnIntervalSec).toBe(2.5);
    await advance(page, 1000);
    expect((await state(page)).remainingMs).toBe(89_000);
  });

  test('keyboard-only navigation works across the menu', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard flow');
    await openApp(page);
    // The four languages come first, then the commands in reading order.
    for (const name of ['PT', 'EN', 'FR', 'ES', 'Adventure', 'Quick Battle', 'Options']) {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
    }
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();
  });
});

import { expect, test } from '@playwright/test';
import { chooseScenario, closeLog, openApp, openLog } from './support/game';

test.describe('10 · Ranking and Match History: queries, pagination, loading, empty and error', () => {
  test('ranking is paginated, sorted and filtered by setup', async ({ page }) => {
    await openApp(page);
    await openLog(page, 'Ranking');
    const table = page.getByRole('table', { name: 'Ranking' });
    await expect(table).toBeVisible();
    await expect(page.getByText(/Page 1 of 3/)).toBeVisible();
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(8);
    await expect(rows.first().locator('td').first()).toHaveText('1');
    const scores = await rows.locator('td:nth-child(3)').allTextContents();
    expect(scores.map(Number)).toEqual([...scores.map(Number)].sort((a, b) => b - a));

    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/Page 2 of 3/)).toBeVisible();
    await expect(rows.first().locator('td').first()).toHaveText('9');
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByText(/Page 1 of 3/)).toBeVisible();

    await page.getByLabel('Setup').selectOption({ label: '60s session · 2s spawns' });
    await expect(page.getByText(/Page 1 of 3/)).toBeVisible();
    await expect(rows.first().locator('td').first()).toHaveText('1');
  });

  test('shows a loading state while the harbour answers slowly', async ({ page }) => {
    await openApp(page, { scenario: 'slow' });
    await openLog(page, 'Ranking');
    await expect(page.getByText('Loading ranking…')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible({ timeout: 5000 });
    await page.getByRole('tab', { name: 'Match History' }).click();
    await expect(page.getByText('Loading match history…')).toBeVisible();
    await expect(page.getByText('No completed matches yet. Set sail!')).toBeVisible({ timeout: 5000 });
  });

  test('empty lists show an empty state', async ({ page }) => {
    await openApp(page, { scenario: 'empty' });
    await openLog(page, 'Ranking');
    await expect(page.getByText('No matches with this configuration yet.')).toBeVisible();
    await page.getByRole('tab', { name: 'Match History' }).click();
    await expect(page.getByText('No completed matches yet. Set sail!')).toBeVisible();
  });

  test('errors are announced and can be retried after recovery (selected in the Network Lab)', async ({ page }) => {
    await openApp(page);
    await chooseScenario(page, 'ranking-fail');

    await openLog(page, 'Ranking');
    await expect(page.getByRole('alert')).toContainText('The server answered 503.');
    await page.getByRole('tab', { name: 'Match History' }).click();
    await expect(page.getByText('No completed matches yet. Set sail!')).toBeVisible();

    await closeLog(page);
    await page.getByRole('button', { name: 'Network Lab' }).click();
    const lab = page.getByRole('dialog', { name: 'Network Lab' });
    await lab.getByRole('button', { name: 'Reset mock server' }).click();
    await lab.getByRole('button', { name: 'Close' }).click();
    await openLog(page, 'Ranking');
    await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible();
  });

  test('the game stays playable when the APIs are down', async ({ page }) => {
    await openApp(page, { scenario: 'network-error' });
    await page.getByRole('button', { name: 'Quick Battle' }).click();
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true);
    await expect(page.getByTestId('hud-score')).toHaveText('0');
  });
});

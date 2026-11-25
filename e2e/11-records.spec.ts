import { expect, test } from '@playwright/test';
import { openApp, sinkIdle, startMatch, waitForResult } from './support/game';

test.describe('11 · Recording a match, refreshing both tabs, recovering a pending record', () => {
  test('a completed match appears once in Match History and in the Ranking for its setup', async ({ page }) => {
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1, playerName: 'Anne E2E' });
    // Warm both tabs first so the test proves they refresh after the new record.
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByText('No completed matches yet. Set sail!')).toBeVisible();

    await startMatch(page);
    const final = await sinkIdle(page);
    await waitForResult(page);
    await expect(page.getByTestId('record-status')).toContainText('Saved');
    await page.getByRole('button', { name: 'Main Menu' }).click();

    await page.getByRole('button', { name: 'Match History' }).click();
    const history = page.getByRole('table', { name: 'Match history' });
    await expect(history.locator('tbody tr')).toHaveCount(1);
    await expect(history.locator('tbody tr').first()).toContainText(String(final.score));
    await expect(history.locator('tbody tr').first()).toContainText('Sunk');
    await expect(history.locator('tbody tr').first()).toContainText('60s / 1s');

    await page.getByRole('tab', { name: 'Ranking' }).click();
    await page.getByLabel('Setup').selectOption({ label: '60s session · 1s spawns (yours)' });
    const ranking = page.getByRole('table', { name: 'Ranking' });
    await expect(ranking.locator('tbody tr[aria-current="true"]')).toHaveCount(1);
    await expect(ranking.locator('tbody tr[aria-current="true"]')).toContainText('Anne E2E');
  });

  test('a record that could not be sent stays pending across refresh and syncs after recovery', async ({ page }) => {
    test.setTimeout(180_000);
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1, scenario: 'offline-on-submit' });
    await startMatch(page);
    await sinkIdle(page);
    await waitForResult(page);
    await expect(page.getByTestId('record-status')).toContainText('Not saved yet', { timeout: 10_000 });

    // The player can start another match while the record is pending.
    await page.getByRole('button', { name: 'Play Again' }).click();
    await page.waitForFunction(() => (window.__PIRATE_BATTLE_TEST__?.getState()?.tick ?? 99) < 60);
    await page.reload(); // abandons the new match, keeps the pending record
    await expect(page.getByText('1 match waiting to sync')).toBeVisible();

    await page.getByRole('button', { name: 'Network Lab' }).click();
    const lab = page.getByRole('dialog', { name: 'Network Lab' });
    await lab.getByLabel('Success — seeded fixtures, multiple pages').check();
    await lab.getByRole('button', { name: 'Close' }).click();
    // Either the scheduled automatic retry or the manual one delivers it.
    const retry = page.getByRole('button', { name: 'Retry now' });
    if (await retry.isVisible()) await retry.click({ timeout: 2000 }).catch(() => {}); // may already have synced
    await expect(page.getByText('1 match waiting to sync')).toBeHidden({ timeout: 30_000 });

    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByRole('table', { name: 'Match history' }).locator('tbody tr')).toHaveCount(1);
  });
});

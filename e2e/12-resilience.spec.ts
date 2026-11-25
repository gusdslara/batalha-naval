import { expect, test } from '@playwright/test';
import { openApp, sinkIdle, startMatch, waitForResult } from './support/game';

test.describe('12 · Timeout after save without duplicates, late responses never win', () => {
  test('a resend after a timeout recovers the stored record instead of duplicating it', async ({ page }) => {
    test.setTimeout(120_000);
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1, scenario: 'timeout-after-save' });
    await startMatch(page);
    await sinkIdle(page);
    await waitForResult(page);
    const status = page.getByTestId('record-status');
    await expect(status).toContainText('Saving');
    // The server stores the match, but Axios times out (6 s); the mutation retries once with the
    // same Idempotency-Key, times out again, and the outbox schedules a backoff.
    await expect(status).toContainText('timed out', { timeout: 25_000 });

    // Impatient captain: repeated manual resends while the server keeps timing out.
    await page.getByRole('button', { name: 'Retry now' }).click();
    await expect(status).toContainText('Saving');

    await page.getByRole('button', { name: 'Main Menu' }).click();
    await page.getByRole('button', { name: 'Network Lab' }).click();
    const lab = page.getByRole('dialog', { name: 'Network Lab' });
    await lab.getByLabel('Success — seeded fixtures, multiple pages').check();
    await lab.getByRole('button', { name: 'Close' }).click();
    const retry = page.getByRole('button', { name: 'Retry now' });
    if (await retry.isVisible()) await retry.click({ timeout: 2000 }).catch(() => {}); // may already have synced
    await expect(page.getByText(/waiting to sync/)).toBeHidden({ timeout: 45_000 });

    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByRole('table', { name: 'Match history' }).locator('tbody tr')).toHaveCount(1);
    const stored = await page.evaluate(
      () => JSON.parse(localStorage.getItem('pirate-battle:mock-db:v1')!).records.filter((r: { playerId: string }) => !r.playerId.startsWith('fixture')).length,
    );
    expect(stored).toBe(1);
  });

  test('out-of-order responses never overwrite the latest page', async ({ page }) => {
    await openApp(page, { scenario: 'out-of-order' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible({ timeout: 10_000 });
    const next = page.getByRole('button', { name: 'Next' });
    const previous = page.getByRole('button', { name: 'Previous' });
    // Fire requests faster than they resolve: page 2, page 3, back to page 2.
    await next.click();
    await next.click({ force: true });
    await previous.click({ force: true });
    await page.waitForTimeout(2500); // every delayed response has landed by now
    await expect(page.getByText(/Page 2 of 3/)).toBeVisible();
    await expect(page.getByText('· updating')).toBeHidden();
    await expect(page.getByRole('table', { name: 'Ranking' }).locator('tbody tr').first().locator('td').first()).toHaveText('9');
  });
});

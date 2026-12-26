import { expect, test } from '@playwright/test';
import { openApp, sinkIdle, startMatch, waitForResult } from './support/game';

test.describe('8 · Result screen and persistence after refresh', () => {
  test('shows score, time, reason and record status, and survives a refresh', async ({ page }) => {
    await openApp(page, { seed: 3, sessionTimeSec: 60, spawnIntervalSec: 1 });
    await startMatch(page);
    const final = await sinkIdle(page);
    await waitForResult(page);

    const seconds = Math.round(final.elapsedMs / 1000);
    const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    await expect(page.getByRole('heading', { name: 'Ship sunk!' })).toBeVisible();
    await expect(page.getByTestId('result-score')).toHaveText(String(final.score));
    await expect(page.getByTestId('result-duration')).toHaveText(duration);
    await expect(page.getByTestId('result-reason')).toHaveText('Destroyed');
    await expect(page.getByTestId('record-status')).toContainText('Saved to the captain’s log');
    await expect(page.getByRole('button', { name: 'Play Again' })).toBeFocused();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Ship sunk!' })).toBeVisible();
    await expect(page.getByTestId('result-score')).toHaveText(String(final.score));
    await expect(page.getByTestId('result-duration')).toHaveText(duration);
    await expect(page.getByTestId('record-status')).toContainText('Saved');

    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByTestId('last-voyage')).toContainText(`${final.score} points in ${duration}`);
    await page.reload();
    await expect(page.getByTestId('last-voyage')).toBeVisible();
  });
});

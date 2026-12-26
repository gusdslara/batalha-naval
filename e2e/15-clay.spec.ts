import { expect, test, type Page } from '@playwright/test';
import { advance, collectConsoleErrors, openApp, press, release, startMatch, state } from './support/game';

/** Share of warm pixels (wood, sand) in a square around a point of the screen: the sea has none. */
async function woodAt(page: Page, x: number, y: number, half = 14) {
  const png = (await page.screenshot({ clip: { x: x - half, y: y - half, width: half * 2, height: half * 2 } })).toString('base64');
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    g.drawImage(image, 0, 0);
    const pixels = g.getImageData(0, 0, image.width, image.height).data;
    let warm = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > pixels[i + 2]! + 12) warm += 1;
    return warm / (pixels.length / 4);
  }, png);
}

test.describe('15 · The clay scene', () => {
  for (const [backend, query] of [['webgpu', ''], ['webgl2', 'renderer=webgl']] as const) {
    test(`draws a match with ${backend}, and the picture follows the ship`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openApp(page, { seed: 7, spawnIntervalSec: 10, query });
      await startMatch(page);
      await expect(page.locator('canvas[data-backend]')).toHaveAttribute('data-backend', backend);
      const from = (await state(page)).playerOnScreen;
      await expect.poll(() => woodAt(page, from.x, from.y)).toBeGreaterThan(0.1);

      await press(page, 'KeyW');
      // Several pictures in one display frame: the last one is the one that counts.
      await page.evaluate(() => {
        for (let i = 0; i < 20; i++) window.__PIRATE_BATTLE_TEST__!.advance(100);
      });
      await release(page, 'KeyW');
      await advance(page, 100);
      const to = (await state(page)).playerOnScreen;
      expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(60);
      await expect.poll(() => woodAt(page, to.x, to.y)).toBeGreaterThan(0.1);
      await expect.poll(() => woodAt(page, from.x, from.y)).toBeLessThan(0.02);
      expect(errors).toEqual([]);
    });
  }
});

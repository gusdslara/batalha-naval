import { expect, test, type Page } from '@playwright/test';
import { WORLD_GEN } from '../src/game/config/gameplay';
import { layoutControls } from '../src/game/config/controlLayout';
import { advance, collectConsoleErrors, openApp, openLog, pointHelm, releaseHelm, startMatch, state } from './support/game';
import { CREASES, expectApart, expectCanvasFillsScreen, expectInside, expectSeaAtEveryEdge, matchBoxes, pressableBoxes, readEdges } from './support/screen';

/**
 * The promise of the game on every screen: the sea reaches all four edges, whatever the aspect ratio,
 * and every plate and control is on screen, large enough and clear of the others.
 */
const SCREENS = [
  { name: 'folded phone', width: 280, height: 653, touch: true },
  { name: 'small phone, portrait', width: 360, height: 640, touch: true },
  { name: 'phone, portrait', width: 390, height: 844, touch: true },
  { name: 'small phone, landscape', width: 640, height: 360, touch: true },
  { name: 'tiny phone, landscape', width: 480, height: 320, touch: true },
  { name: 'phone, landscape', width: 844, height: 390, touch: true },
  { name: 'tablet, portrait', width: 820, height: 1180, touch: true },
  { name: 'square window', width: 900, height: 900, touch: false },
  { name: 'ultrawide window', width: 2100, height: 900, touch: false },
  { name: 'large window', width: 1920, height: 1080, touch: false },
] as const;

/** A start in wide water: whatever fills a whole side of the picture here is a bar and not an island. */
const OPEN_SEA = 291;

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

async function expectControlsFit(page: Page, touch: boolean, insets = NO_INSETS) {
  const { width, height } = page.viewportSize()!;
  const boxes = await matchBoxes(page);
  const names = boxes.map((b) => b.name);
  expect(names).toEqual(['health', 'score', 'clock', 'pause', ...(touch ? ['helm', 'fireLeft', 'fireFront', 'fireRight', 'ability'] : ['weapon 1', 'weapon 2', 'weapon 3', 'weapon 4'])]);
  const plan = layoutControls({ width, height, insets, touch });
  expectInside(boxes, plan.safe);
  expectApart(boxes);
  // The signs of the compass keep out of these rectangles, so the real boxes must stay in them.
  const planned = { health: plan.hudLeft, score: plan.hudRight, clock: plan.hudRight, pause: plan.hudRight, helm: plan.stick, fireLeft: plan.guns, fireFront: plan.guns, fireRight: plan.guns, ability: plan.guns, 'weapon 1': plan.weapons, 'weapon 2': plan.weapons, 'weapon 3': plan.weapons, 'weapon 4': plan.weapons };
  for (const box of boxes) {
    const area = planned[box.name as keyof typeof planned];
    if (area) expectInside([box], area);
  }
  const sizeOf = (name: string) => Math.min(...boxes.filter((b) => b.name === name).map((b) => Math.min(b.width, b.height)));
  expect(sizeOf('pause')).toBeGreaterThanOrEqual(44);
  if (touch) for (const name of ['helm', 'fireLeft', 'fireFront', 'fireRight']) expect(sizeOf(name)).toBeGreaterThanOrEqual(width < 320 ? 44 : 48);
  if (touch) expect(sizeOf('ability')).toBeGreaterThanOrEqual(44);
}

/** Where the words really are: the sheet of clay under them reaches past the edge of its button on purpose. */
const LINES = '.letters-line';

/** The menu screens never scroll as a page, and every button lies on the panel, clear of its rounded edge. */
async function expectMenuFits(page: Page, atLeast = 4) {
  const { width, height } = page.viewportSize()!;
  // The sheet is slapped onto the table: measure it once it lies still.
  await page.locator('main section').first().evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)));
  const boxes = await pressableBoxes(page);
  expect(boxes.length).toBeGreaterThanOrEqual(atLeast);
  const panel = (await page.locator('main section').first().boundingBox())!;
  expectInside([{ name: 'panel', ...panel }], { x: 0, y: 0, width, height });
  expectInside(boxes, { x: panel.x + 10, y: panel.y + 4, width: panel.width - 20, height: panel.height - 8 });
  expectApart(boxes);
  // Words may break into two lines, but never leave their button.
  await expect(page.locator(`main button ${LINES}`).first()).toBeAttached();
  const spilled = await page.locator('main button').evaluateAll(
    (all, lines) =>
      all
        .filter((e) => {
          const box = e.getBoundingClientRect();
          return [...e.querySelectorAll(lines)].some((line) => {
            const text = line.getBoundingClientRect();
            return text.left < box.left + 7 || text.right > box.right - 7 || text.top < box.top || text.bottom > box.bottom;
          });
        })
        .map((e) => e.textContent),
    LINES,
  );
  expect(spilled).toEqual([]);
  const [down, aside] = await page.locator('main').evaluate((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth] as const);
  expect(down).toBe(0);
  expect(aside).toBeLessThanOrEqual(2); // the sheet lies a little crooked; the page never moves sideways
}

/** What a player finds who has played before; `unsent` leaves the record in the outbox. */
const seedResult = (page: Page, screen: 'menu' | 'result', unsent: boolean) =>
  page.addInitScript(
    ({ screen, unsent }) => {
      const record = {
        matchId: 'm1', playerId: 'p1', playerName: 'Grace', endedAt: '2026-01-01T00:00:00.000Z', score: 12, durationMs: 84_000,
        endReason: 'destroyed', config: { sessionTimeSec: 120, spawnIntervalSec: 3 },
      };
      // A match full of news: the longest result screen there is.
      const facts = {
        rulesVersion: 3, seed: 1, score: 1240, durationMs: 84_000, endReason: 'destroyed', sessionTimeSec: 120, spawnIntervalSec: 3,
        kills: { chaser: 9, shooter: 5, sloop: 2, mortar: 1, galleon: 1 }, sunkBy: {}, elites: 1, boss: true, forts: 1, chests: 3, coins: 40, level: 7,
        cards: ['hull', 'sails', 'ram', 'magnet', 'hotShot', 'hull', 'twinBow'], bestCombo: 9, bestMultiplier: 5, objectives: 3, objectivesGiven: 3,
        damageTaken: 100, healed: 0, dashes: 4, pickups: {},
      };
      const news = { newFeats: ['broadsider', 'matador', 'galleonSlayer'], rankUp: 'boatswain', newBest: true };
      localStorage.setItem('pirate-battle:last-result:v1', JSON.stringify({ record, seed: 1, facts, news }));
      localStorage.setItem('pirate-battle:captain-log:v1', JSON.stringify({ version: 1, matches: 3, feats: { firstBlood: 1 } }));
      const entry = { record, status: 'failed', attempts: 1, nextAttemptAt: 0, lastError: 'An old sentence' };
      localStorage.setItem('pirate-battle:outbox:v1', JSON.stringify(unsent ? { entries: [entry], saved: [] } : { entries: [], saved: ['m1'] }));
      sessionStorage.setItem('batalha-naval:screen:v1', screen);
    },
    { screen, unsent },
  );

test.describe('13 · The game fills any screen', () => {
  for (const screen of SCREENS) {
    test.describe(`${screen.width}x${screen.height} (${screen.name})`, () => {
      test.use({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.touch, isMobile: screen.touch, deviceScaleFactor: 1 });

      test('menu: sea to every edge, all buttons on screen in the four languages', async ({ page }) => {
        const errors = collectConsoleErrors(page);
        await openApp(page, { seed: 7 });
        await expectCanvasFillsScreen(page);
        await expectSeaAtEveryEdge(page);
        for (const language of ['PT', 'FR', 'ES', 'EN']) {
          const button = page.getByRole('button', { name: language, exact: true });
          await (screen.touch ? button.tap() : button.click()); // a mouse would bring the longer keyboard guide
          await expectMenuFits(page);
        }
        await page.getByRole('button', { name: 'Options' }).click();
        await expect(page.getByRole('button', { name: 'Save' })).toBeInViewport({ ratio: 1 });
        await page.getByRole('button', { name: 'Back' }).click();
        await openLog(page, 'Ranking');
        await expect(page.getByRole('table', { name: 'Ranking' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await expectSeaAtEveryEdge(page);
        expect(errors).toEqual([]);
      });

      test('match: sea to every edge, HUD and controls fit without touching', async ({ page }) => {
        const errors = collectConsoleErrors(page);
        await openApp(page, { seed: OPEN_SEA, spawnIntervalSec: 10 });
        await startMatch(page);
        await advance(page, 500);
        await expectCanvasFillsScreen(page);
        await expectSeaAtEveryEdge(page, true);
        await expectControlsFit(page, screen.touch);

        // The same sea on every screen, and as much of it: only the shape of the window differs.
        const s = await state(page);
        expect([s.config.arena.width, s.config.arena.height]).toEqual([WORLD_GEN.size, WORLD_GEN.size]);
        expect(Math.abs((s.view.width * s.view.height) / (1280 * 720) - 1)).toBeLessThan(0.02);
        expect(s.view.width * s.view.scale).toBeCloseTo(screen.width, 0);
        expect(s.view.height * s.view.scale).toBeCloseTo(screen.height, 0);
        expect(errors).toEqual([]);
      });

      if (!screen.touch) return;
      test('turning the device during a match keeps the screen filled', async ({ page }) => {
        const errors = collectConsoleErrors(page);
        await openApp(page, { seed: OPEN_SEA, spawnIntervalSec: 10 });
        await startMatch(page);
        await advance(page, 500);
        const before = await state(page);

        for (const turned of [true, false]) {
          await page.setViewportSize(turned ? { width: screen.height, height: screen.width } : { width: screen.width, height: screen.height });
          const dialog = page.getByRole('dialog', { name: 'Paused' });
          await expect(dialog).toContainText('orientation change');
          await expectCanvasFillsScreen(page);
          await dialog.getByRole('button', { name: 'Resume' }).tap();
          await expect(dialog).toBeHidden();
          await expectSeaAtEveryEdge(page, true);
          await expectControlsFit(page, true);

          const now = await state(page);
          expect(now.view.width > now.view.height).toBe(turned === (screen.width < screen.height));
          expect(now.view.scale).toBeCloseTo(before.view.scale, 1); // the window turned: nothing shrank
          expect(now.config.arena).toEqual(before.config.arena);
          expect(now.tick).toBe(before.tick); // no time passed for the match
          expect(now.player).toEqual(before.player);
        }
        expect(errors).toEqual([]);
      });
    });
  }

  test.describe('phone turned during a match', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });

    test('the stick still sails where the finger points on the screen', async ({ page }) => {
      await openApp(page, { seed: 7, spawnIntervalSec: 10 });
      await startMatch(page);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).tap();
      for (const angle of [0, Math.PI / 2]) {
        await pointHelm(page, angle);
        await advance(page, 1500); // comes about
        // The picture is bolted to the ship and never turned: courses on the sea are courses on the screen.
        const from = (await state(page)).player;
        await advance(page, 400);
        const to = (await state(page)).player;
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(8);
        expect(Math.atan2(to.y - from.y, to.x - from.x)).toBeCloseTo(angle, 1);
      }
      await releaseHelm(page);
    });
  });

  test.describe('phone with a notch', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });

    test('controls stay inside the safe area while the match reaches every edge of the screen', async ({ page }) => {
      const insets = { top: 0, right: 47, bottom: 21, left: 47 };
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
      await openApp(page, { seed: 7, spawnIntervalSec: 10 });
      await expectMenuFits(page);
      await startMatch(page);
      await advance(page, 500);
      await expectCanvasFillsScreen(page);
      await expectControlsFit(page, true, insets);
      // No rope and no strip of sea beside the match: ships sail under the notch too.
      await expectSeaAtEveryEdge(page, true);
    });
  });

  test.describe('desktop window', () => {
    test.use({ viewport: { width: 1440, height: 810 } });

    test('resizing the window neither pauses the match nor uncovers an edge', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openApp(page, { seed: 7, spawnIntervalSec: 10 });
      await startMatch(page);
      const { arena } = (await state(page)).config;
      for (const size of [{ width: 1000, height: 900 }, { width: 1900, height: 500 }, { width: 1440, height: 810 }]) {
        await page.setViewportSize(size);
        await expectCanvasFillsScreen(page);
        await advance(page, 100);
        await expectControlsFit(page, false);
        const edges = await readEdges(page);
        expect(edges.black).toBeLessThan(CREASES);
        expect(edges.sea).toBeGreaterThan(0.55);
        const s = await state(page);
        expect(s.phase).toBe('running');
        expect(s.config.arena).toEqual(arena);
      }
      expect(errors).toEqual([]);
    });

    test('the cannon badges turn into rings while a ship sails under them', async ({ page }) => {
      // An idle ship in the middle of the picture: sooner or later somebody comes from the south.
      await openApp(page, { seed: 7, spawnIntervalSec: 1, query: 'playerHp=9000' });
      await startMatch(page);
      const badges = page.getByRole('list', { name: 'Cannons' });
      await expect(badges).not.toHaveAttribute('data-covered');
      for (let i = 0; i < 400 && !(await state(page)).covered.weapons; i++) await advance(page, 200);
      expect((await state(page)).covered.weapons).toBe(true);
      await expect(badges).toHaveAttribute('data-covered', 'true');
    });

    test('the edge check notices a brown bar four pixels high', async ({ page }) => {
      await openApp(page, { seed: 7 });
      await expectSeaAtEveryEdge(page);
      await page.evaluate(() => {
        const bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;inset:auto 0 0;height:4px;background:#3a2a1e;z-index:9';
        document.body.append(bar);
      });
      expect((await readEdges(page)).warm).toBeGreaterThanOrEqual(1440 * 4);
    });
  });

  test('a returning player with an unsent record still finds every button in small windows', async ({ browser, baseURL }) => {
    const views = [[640, 360, true], [360, 640, true], [480, 320, true], [640, 360, false], [360, 640, false], [320, 568, false]] as const;
    for (const [width, height, touch] of views) {
      const context = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'en-US' });
      const page = await context.newPage();
      await seedResult(page, 'menu', true);
      await openApp(page);
      await expect(page.getByText('1 match waiting to sync')).toBeVisible();
      await expect(page.getByTestId('last-voyage')).toBeInViewport({ ratio: 1 });
      await expectMenuFits(page);
      await context.close();
    }
  });

  test('the result screen fits small phones in the four languages', async ({ browser, baseURL }) => {
    for (const viewport of [{ width: 480, height: 320 }, { width: 568, height: 320 }, { width: 320, height: 568 }]) {
      for (const locale of ['pt-BR', 'en-US', 'fr-FR', 'es-ES']) {
        const context = await browser.newContext({ baseURL, viewport, hasTouch: true, isMobile: true, locale });
        const page = await context.newPage();
        await seedResult(page, 'result', false);
        await page.goto('/?testMode=1');
        await expect(page.getByTestId('result-score')).toBeVisible();
        await expectMenuFits(page, 2);
        const again = page.locator('main button').first();
        // One line: all words of the label stand at the same height.
        const drop = await again.locator(`${LINES} canvas`).evaluateAll((words) => {
          const tops = words.map((w) => w.getBoundingClientRect().top);
          return Math.max(...tops) - Math.min(...tops);
        });
        expect(drop).toBeLessThan(4);
        await context.close();
      }
    }
  });

  test.describe('first picture', () => {
    test.use({ reducedMotion: 'reduce' }); // without the fade-in nothing hides an empty canvas

    test('a canvas is never shown before it is drawn', async ({ page }) => {
      await page.addInitScript(() => {
        const seen: number[][] = [];
        Object.assign(window, { __firstPixels: seen });
        // Runs right after the insertion, in the same task, so the drawing buffer is still readable.
        new MutationObserver((changes) => {
          for (const node of changes.flatMap((c) => [...c.addedNodes])) {
            if (!(node instanceof HTMLCanvasElement) || !node.dataset.backend) continue;
            const g = new OffscreenCanvas(1, 1).getContext('2d')!;
            g.drawImage(node, 4, 4, 1, 1, 0, 0, 1, 1);
            seen.push([...g.getImageData(0, 0, 1, 1).data]);
          }
        }).observe(document, { childList: true, subtree: true });
      });
      await openApp(page, { seed: OPEN_SEA });
      await expectCanvasFillsScreen(page);
      await startMatch(page);
      const pixels = await page.evaluate(() => (window as unknown as { __firstPixels: number[][] }).__firstPixels);
      expect(pixels.length).toBeGreaterThanOrEqual(2); // menu, loading screen and match
      for (const [r, , b, a] of pixels) {
        expect(a).toBe(255);
        expect(b! - r!).toBeGreaterThan(40);
      }
    });
  });
});

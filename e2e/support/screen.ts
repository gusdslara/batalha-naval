import { expect, type Page } from '@playwright/test';

export interface Box { name: string; x: number; y: number; width: number; height: number }

const right = (b: Box) => b.x + b.width;
const bottom = (b: Box) => b.y + b.height;
/** Half a pixel for sub-pixel layout. */
const SLACK = 0.5;

/** The canvas is the screen: same origin, same size, no matter the shape of the window. */
export async function expectCanvasFillsScreen(page: Page) {
  await page.locator('canvas[data-backend]').waitFor(); // it joins the page with its first picture
  await expect
    .poll(() =>
      page.evaluate(() => {
        const all = document.querySelectorAll('canvas[data-backend]');
        const { left, top, right, bottom } = all[0]!.getBoundingClientRect();
        const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;
        const { scrollWidth, scrollHeight } = document.documentElement;
        return {
          canvases: all.length,
          covers: near(left, 0) && near(top, 0) && near(right, innerWidth) && near(bottom, innerHeight),
          scrolls: scrollWidth > innerWidth || scrollHeight > innerHeight,
        };
      }),
    )
    .toEqual({ canvases: 1, covers: true, scrolls: false });
}

export interface EdgeReport {
  pixels: number;
  /** Share of the ring that is the blue of the sea. */
  sea: number;
  /** Pixels redder than blue: the old brown table, a black bar's fringe, sand, wood. The sea has none. */
  warm: number;
  /** The side with the largest share of them: 1 is a bar along the whole side, less is an island that the picture cuts. */
  warmSide: number;
  /** Share of nearly black pixels: empty canvas or letterbox bars. */
  black: number;
}

/** Colours of the outermost `ring` screenshot pixels on all four sides, read from what is really painted. */
export async function readEdges(page: Page, ring = 4): Promise<EdgeReport> {
  const png = (await page.screenshot({ animations: 'disabled' })).toString('base64');
  return page.evaluate(
    async ({ png, ring }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const { width, height } = image;
      const g = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
      g.drawImage(image, 0, 0);
      const report = { pixels: 0, sea: 0, warm: 0, warmSide: 0, black: 0 };
      const strips = [[0, 0, width, ring], [0, height - ring, width, ring], [0, ring, ring, height - ring * 2], [width - ring, ring, ring, height - ring * 2]] as const;
      for (const [x, y, w, h] of strips) {
        const { data } = g.getImageData(x, y, w, h);
        const before = report.warm;
        for (let i = 0; i < data.length; i += 4) {
          const [r, green, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
          report.pixels += 1;
          if (b > r + 40) report.sea += 1;
          if (r > b) report.warm += 1;
          if (r + green + b < 60) report.black += 1;
        }
        report.warmSide = Math.max(report.warmSide, (report.warm - before) / (data.length / 4));
      }
      report.sea /= report.pixels;
      report.black /= report.pixels;
      return report;
    },
    { png, ring },
  );
}

/** Share of nearly black pixels in the creases between two sheets of sea; the thinnest bar is ten times that. */
export const CREASES = 0.005;

/** Sea up to the last pixel on every side: no bars, no border, no brown table. In a match the picture may cut an island. */
export async function expectSeaAtEveryEdge(page: Page, islands = false) {
  await page.locator('canvas[data-backend]').waitFor();
  const edges = await readEdges(page);
  if (islands) expect(edges.warmSide, JSON.stringify(edges)).toBeLessThan(0.6);
  else expect(edges, JSON.stringify(edges)).toMatchObject({ warm: 0 });
  expect(edges.black).toBeLessThan(CREASES);
  // The rest is pale clay: the lip of a wave and the foam of an island near the edge.
  expect(edges.sea).toBeGreaterThan(islands ? 0.55 : 0.9);
}

/** Boxes of the HUD plates and of every control the player can see during a match. */
export const matchBoxes = (page: Page): Promise<Box[]> =>
  page.evaluate(() => {
    const plate = (testId: string) => document.querySelector(`[data-testid="${testId}"]`)?.closest('.clay') ?? null;
    const parts: Array<[string, Element | null]> = [
      ['health', plate('hud-health')],
      ['score', plate('hud-score')],
      ['clock', plate('hud-time')],
      ['pause', document.querySelector('header button')],
      ['helm', document.querySelector('[data-testid="helm"]')],
      ...[...document.querySelectorAll('button[data-control]')].map((e): [string, Element] => [e.getAttribute('data-control')!, e]),
      ...[...document.querySelectorAll('header li[data-ready]')].map((e, i): [string, Element] => [`weapon ${i + 1}`, e]),
    ];
    return parts.flatMap(([name, e]) => {
      const box = e?.getBoundingClientRect();
      return box && box.width > 0 ? [{ name, x: box.x, y: box.y, width: box.width, height: box.height }] : [];
    });
  });

/** Boxes of everything that can be pressed on a menu screen. */
export const pressableBoxes = (page: Page): Promise<Box[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('main button, main input, main select')].flatMap((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return width > 0 ? [{ name: e.getAttribute('aria-label') ?? e.textContent?.trim() ?? e.tagName, x, y, width, height }] : [];
    }),
  );

export function expectInside(boxes: Box[], area: { x: number; y: number; width: number; height: number }) {
  const outside = boxes.filter(
    (b) => b.x < area.x - SLACK || b.y < area.y - SLACK || right(b) > area.x + area.width + SLACK || bottom(b) > area.y + area.height + SLACK,
  );
  expect(outside, 'boxes outside their area').toEqual([]);
}

export function expectApart(boxes: Box[]) {
  const hits = boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter((b) => Math.min(right(a), right(b)) - Math.max(a.x, b.x) > SLACK && Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y) > SLACK)
      .map((b) => `${a.name} × ${b.name}`),
  );
  expect(hits, 'overlapping boxes').toEqual([]);
}

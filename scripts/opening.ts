/**
 * Films the opening screen (index.html) with the real game: the captain at the wheel of his ship, played for the
 * lens and photographed pose by pose. Writes src/assets/opening. Needs ffmpeg with an AV1 encoder.
 *
 *   bun scripts/opening.ts            everything
 *   bun scripts/opening.ts --pieces   only the sign, the board, the coin and the button
 */
import { chromium } from '@playwright/test';
import { $ } from 'bun';
import { mkdirSync, rmSync } from 'node:fs';
import type { Direction } from '../src/game/renderer/crewView';

const root = `${import.meta.dir}/..`;
const out = `${root}/src/assets/opening`;
const work = `${root}/node_modules/.cache/opening`;
const PORT = 4186;
/** Pictures per second, as in the game. */
const FPS = 12;
const CRF = 44;

type Act = Direction['act'];
const calm: Act = { lids: 0, mouth: 0, brow: -0.3, head: [0, 0, 0], look: [0, 0], lean: 0.06, roll: 0, squash: 1 };
const left: Act = { ...calm, head: [0.22, 0, 0.03], look: [0.35, 0], roll: 0.03 };
const shout: Act = { ...calm, mouth: 2, brow: -1, head: [0, -0.2, 0.08], lean: -0.1, squash: 1.08, handR: [0.34, 0.95, 0.42] };

/** The takes. Every one is a photograph of its own: the clay is touched between them. */
const TAKES = {
  steerA: { act: left, wheel: 0.42, letGo: false },
  steerB: { act: { ...left, squash: 1.015 }, wheel: 0.36, letGo: false },
  back: { act: { ...calm, head: [0.1, 0, 0], look: [0.12, 0] }, wheel: 0.16, letGo: false },
  blink: { act: { ...calm, lids: 1, squash: 0.985 }, wheel: 0.02, letGo: false },
  look: { act: { ...calm, brow: -0.2 }, wheel: 0, letGo: false },
  lookB: { act: { ...calm, brow: -0.35, squash: 1.015 }, wheel: -0.03, letGo: false },
  breath: { act: { ...calm, squash: 0.92, brow: -0.7, head: [0, 0.14, 0], lean: 0.14 }, wheel: -0.05, letGo: false },
  lift: { act: { ...calm, squash: 0.97, brow: -0.9, mouth: 1, head: [0, 0, 0.03], lean: 0, handR: [0.45, 0.2, 0.55] }, wheel: -0.1, letGo: true },
  arrA: { act: { ...shout, squash: 1.12 }, wheel: -0.16, letGo: true },
  arrB: { act: { ...shout, roll: 0.035, handR: [0.3, 0.98, 0.36] }, wheel: -0.18, letGo: true },
  arrC: { act: { ...shout, mouth: 3, roll: -0.03, head: [0, -0.16, -0.05], handR: [0.4, 0.92, 0.46] }, wheel: -0.16, letGo: true },
  arrD: { act: { ...shout, roll: 0.02, head: [0.05, -0.22, 0.06] }, wheel: -0.18, letGo: true },
  proud: { act: { ...calm, mouth: 3, brow: -0.8, squash: 0.97, handR: [0.45, 0.35, 0.55] }, wheel: -0.08, letGo: true },
} satisfies Record<string, { act: Act; wheel: number; letGo: boolean }>;
type Take = keyof typeof TAKES;

/**
 * The film, picture by picture, photographed in this order so that the sea goes on behind him. It opens on the shout,
 * which is also the still, and ends on the breath before it, so it can run in a circle. Calm poses stand for two pictures.
 */
const FILM: Array<[Take, number]> = [
  ['arrA', 1], ['arrB', 1], ['arrC', 1], ['arrD', 1], ['arrB', 1], ['arrC', 1], ['arrD', 1], ['arrB', 1], ['proud', 2], ['proud', 2],
  ['look', 2], ['lookB', 2], ['blink', 1], ['look', 2], ['back', 1], ['steerA', 2], ['steerB', 2], ['steerA', 2], ['back', 1],
  ['look', 2], ['blink', 1], ['lookB', 2], ['breath', 2], ['lift', 1],
];

/** Where the lens stands, and where the ship in the distance lies: ahead of the captain, to starboard, turned by. */
const CUTS = {
  tall: { width: 360, height: 780, lens: [30, 2.4, 0.6], aim: [0, -0.8, 1.1], ship: [-330, -62, 1.3] },
  wide: { width: 960, height: 540, lens: [19.5, 0.8, 1.5], aim: [0, 0.6, 4.2], ship: [-330, -120, 1] },
} satisfies Record<string, { width: number; height: number; lens: Direction['lens']; aim: Direction['aim']; ship: [number, number, number] }>;

async function pieces() {
  const bundle = await Bun.build({ entrypoints: [`${import.meta.dir}/opening-page.ts`], target: 'browser', format: 'iife' });
  const base64 = async (path: string) => Buffer.from(await Bun.file(`${root}/${path}`).arrayBuffer()).toString('base64');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: await bundle.outputs[0]!.text() });
    const made = await page.evaluate(
      ([wasm, font]) => (window as unknown as { drawPieces: (...args: string[]) => Promise<Record<string, string>> }).drawPieces(wasm!, font!),
      [await base64('src/clay/kiln.wasm'), await base64('node_modules/@fontsource/fredoka/files/fredoka-latin-700-normal.woff2')],
    );
    for (const [name, url] of Object.entries(made)) await Bun.write(`${out}/${name}.webp`, Buffer.from(url.split(',')[1]!, 'base64'));
  } finally {
    await browser.close();
  }
}

async function film(name: keyof typeof CUTS) {
  const { width, height, lens, aim, ship } = CUTS[name];
  const browser = await chromium.launch({
    args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--disable-vulkan-surface'],
  });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'en-US' });
    await page.goto(`http://127.0.0.1:${PORT}/?testMode=1&manualClock=1&seed=3&mates=0&quality=high`);
    await page.getByRole('button', { name: 'Adventure' }).click({ timeout: 60_000 });
    await page.waitForFunction(() => window.__PIRATE_BATTLE_TEST__?.ready === true, undefined, { timeout: 120_000 });
    await page.addStyleTag({ content: '[data-match] > :not(:first-child), [class*=lens] { display: none !important }' });
    const play = (take: Take) =>
      page.evaluate((direction) => {
        const game = window.__PIRATE_BATTLE_TEST__!;
        game.direct(direction);
        game.film([1000 / 12]);
      }, { ...TAKES[take], lens, aim } as Direction);
    await page.evaluate(([ahead, aside, turn]) => window.__PIRATE_BATTLE_TEST__!.pose('shooter', ahead, aside, turn), ship);
    // Fine copies, open mouths and fingerprints come out of the kiln last.
    await play('arrA');
    await page.waitForTimeout(12_000);
    for (const [i, [take]] of FILM.entries()) {
      await play(take);
      await page.screenshot({ path: `${work}/${name}-${i}.png` });
    }
  } finally {
    await browser.close();
  }
  const list = FILM.flatMap(([, pictures], i) => Array<string>(pictures).fill(`file '${work}/${name}-${i}.png'\nduration ${1 / FPS}`)).join('\n');
  await Bun.write(`${work}/${name}.txt`, list);
  // The grain of the game would be most of the file; a little of it is laid on again by the decoder.
  const clean = 'hqdn3d=3:2:0:0,format=yuv420p';
  await $`ffmpeg -y -v error -f concat -safe 0 -i ${work}/${name}.txt -vf ${`fps=${FPS},${clean}`} -c:v libsvtav1 -preset 3 -crf ${CRF} -g 999 -svtav1-params tune=0 -loop 0 ${out}/${name}.avif`;
  await $`ffmpeg -y -v error -i ${work}/${name}-0.png -vf ${clean} -c:v libwebp -quality 62 -compression_level 6 ${out}/${name}.webp`;
  // A few hundred bytes that travel inside index.html: colours in the right places from the very first frame.
  await $`ffmpeg -y -v error -i ${work}/${name}-0.png -vf ${`scale=${name === 'tall' ? '18:39' : '48:27'}:flags=area`} -c:v libwebp -quality 40 ${out}/${name}-blur.webp`;
}

mkdirSync(out, { recursive: true });
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
await pieces();
if (!process.argv.includes('--pieces')) {
  await $`bunx vite build --outDir ${work}/site --emptyOutDir`.quiet();
  const server = Bun.spawn(['bunx', 'vite', 'preview', '--outDir', `${work}/site`, '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdout: 'ignore', stderr: 'ignore' });
  try {
    for (let i = 0; i < 50 && !(await fetch(`http://127.0.0.1:${PORT}/`).then((r) => r.ok, () => false)); i++) await Bun.sleep(200);
    for (const name of Object.keys(CUTS) as Array<keyof typeof CUTS>) await film(name);
  } finally {
    server.kill();
  }
}
console.log(await $`ls -la ${out}`.text());

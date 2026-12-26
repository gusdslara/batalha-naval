/** Models the app icons in clay and writes them to public/icons: `bun scripts/icons.ts`. */
import { chromium } from '@playwright/test';

const root = `${import.meta.dir}/..`;
const bundle = await Bun.build({ entrypoints: [`${import.meta.dir}/icons-page.ts`], target: 'browser', format: 'iife' });
const wasm = Buffer.from(await Bun.file(`${root}/src/clay/kiln.wasm`).arrayBuffer()).toString('base64');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: await bundle.outputs[0]!.text() });
  for (const [name, size, maskable] of [['icon-192', 192, false], ['icon-512', 512, false], ['maskable-512', 512, true], ['apple-touch-icon', 180, true]] as const) {
    const url = await page.evaluate(
      ([bytes, width, whole]) => (window as unknown as { drawIcon: (...args: [string, number, boolean]) => Promise<string> }).drawIcon(bytes, width, whole),
      [wasm, size, maskable] as [string, number, boolean],
    );
    await Bun.write(`${root}/public/icons/${name}.png`, Buffer.from(url.split(',')[1]!, 'base64'));
    console.log(`public/icons/${name}.png`);
  }
} finally {
  await browser.close();
}

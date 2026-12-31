import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4183);
const BASE_URL = `http://127.0.0.1:${PORT}`;
/** The tests never touch dist/: that folder may be on air (see .claude/launch.json). */
const OUT_DIR = process.env.E2E_OUT ?? 'dist-e2e'; // shards that run side by side need one each

/** WebGPU without a graphics card: the same renderer players get, drawn by SwiftShader. */
const SOFTWARE_WEBGPU = [
  '--enable-unsafe-webgpu',
  '--use-webgpu-adapter=swiftshader',
  '--use-angle=swiftshader',
  '--enable-features=Vulkan',
  '--use-vulkan=swiftshader',
  '--disable-vulkan-surface',
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // The scene runs on a software rasterizer in headless Chromium; cap parallelism to keep timings honest.
  workers: 2,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: BASE_URL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: SOFTWARE_WEBGPU },
  },
  timeout: 120_000,
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    // The full-screen spec opens its own screens, so one project is enough for it.
    { name: 'mobile-chromium', use: { ...devices['Pixel 7 landscape'] }, testIgnore: /13-fullscreen/ },
    // Portrait is a first-class way to play: every flow that sails, fires or pauses runs there too.
    { name: 'mobile-portrait', use: { ...devices['Pixel 7'] }, testMatch: /(03|04|07|09|17|18|19|visual).*\.spec\.ts/ },
  ],
  webServer: {
    // Tests run against the optimised build, exactly like the published deploy (MSW included).
    command: `bunx vite build --outDir ${OUT_DIR} --emptyOutDir && bunx vite preview --outDir ${OUT_DIR} --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false, // always test a fresh build of the current code
    timeout: 180_000,
  },
});

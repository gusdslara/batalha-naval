import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

/** Long enough for a worker to take over a page; after that MSW does it its own way, with a reload. */
const CLAIM_MS = 1500;

/**
 * A forced refresh opens the page outside the control of its worker, and MSW answers that by loading the page
 * once more, in front of the player. Ours takes over when asked to (vite-offline.ts).
 */
async function takeControl() {
  const active = (await navigator.serviceWorker.getRegistration())?.active;
  if (!active || navigator.serviceWorker.controller) return;
  await new Promise<void>((resolve) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
    setTimeout(resolve, CLAIM_MS);
    active.postMessage({ type: 'CLAIM' });
  });
}

/** MSW runs in every environment (dev, Playwright and the published build): it *is* the backend. */
export async function startMockWorker(): Promise<void> {
  if (import.meta.env.PROD) await takeControl();
  const worker = setupWorker(...handlers);
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}${import.meta.env.PROD ? 'sw.js' : 'mockServiceWorker.js'}` },
    quiet: import.meta.env.PROD,
    onUnhandledRequest(request, print) {
      // Assets, fonts and the app bundle are not mocked; only warn about unknown API calls.
      if (new URL(request.url).pathname.startsWith('/api/')) print.warning();
    },
  });
}

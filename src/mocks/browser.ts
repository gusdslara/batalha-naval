import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

/** MSW runs in every environment (dev, Playwright and the published build): it *is* the backend. */
export async function startMockWorker(): Promise<void> {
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

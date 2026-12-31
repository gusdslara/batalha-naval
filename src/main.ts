import { mount } from 'svelte';
import { backendStarts } from './api/backend';
import { createQueryClient } from './api/queryClient';
import App from './app/App.svelte';
import { seaOrPatience, splash, stylesReady } from './app/splash';
import { installClaySkins } from './ui/clay/skins';
import { watchInput } from './game/input/inputDevice';
import { watchPadMenu } from './ui/padMenu';
import './ui/theme.css';

/** Shares of the bar on the opening screen: files (index.html counts them), clay, first picture. */
const FILES = 0.5;
const CLAY = 0.95;

/** MSW is the backend in every environment. Requests wait for it (api/backend.ts); the menu does not. */
function startBackend() {
  const start = import('./mocks/browser').then(({ startMockWorker }) => startMockWorker());
  // The game stays playable; ranking/history will surface their own error states.
  start.catch((error: unknown) => console.warn('Mock API unavailable — ranking and history are offline.', error));
  backendStarts(start);
}

/** The rest of the game is stored for offline play once nobody is waiting for the network any more. */
function storeForOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready.then(({ active }) => active?.postMessage({ type: 'FILL' }));
}

async function bootstrap() {
  splash.to(FILES, 'clay');
  watchPadMenu();
  watchInput();
  startBackend();
  // The scene is a large download: it travels while the clay of the menu is pressed. The backdrop reports a failure.
  import('./features/menu/menuScene').catch(() => {});

  const skins = installClaySkins((ratio) => splash.to(FILES + (CLAY - FILES) * ratio, 'clay'));
  await Promise.all([stylesReady(), skins.catch((error: unknown) => console.warn('Clay skins unavailable.', error))]);

  const root = document.getElementById('root');
  if (!root) throw new Error('#root not found');
  splash.to(CLAY, 'sail');
  mount(App, {
    target: root,
    props: {
      queryClient: createQueryClient(),
    },
  });
  await seaOrPatience();
  splash.leave();
  storeForOffline();
}

bootstrap().catch((error: unknown) => {
  console.error('The game could not start.', error);
  splash.fail();
});

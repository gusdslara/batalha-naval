import { mount } from 'svelte';
import { createQueryClient } from './api/queryClient';
import App from './app/App.svelte';
import { installClaySkins } from './ui/clay/skins';
import { watchInput } from './game/input/inputDevice';
import { watchPadMenu } from './ui/padMenu';
import './ui/theme.css';

async function bootstrap() {
  watchPadMenu();
  watchInput();
  const skinsReady = installClaySkins();
  try {
    // MSW is the backend in every environment, so it must be ready before the first query fires.
    const { startMockWorker } = await import('./mocks/browser');
    await startMockWorker();
  } catch (error) {
    // The game stays playable; ranking/history will surface their own error states.
    console.warn('Mock API unavailable — ranking and history are offline.', error);
  }

  await skinsReady.catch((error: unknown) => console.warn('Clay skins unavailable.', error));
  const root = document.getElementById('root');
  if (!root) throw new Error('#root not found');
  mount(App, {
    target: root,
    props: {
      queryClient: createQueryClient(),
    },
  });
}

void bootstrap();

import { mount } from 'svelte';
import { createQueryClient } from './api/queryClient';
import App from './app/App.svelte';
import { installFeltSkins } from './ui/felt/skins';
import './ui/theme.css';

async function bootstrap() {
  const skinsReady = installFeltSkins();
  try {
    // MSW is the backend in every environment, so it must be ready before the first query fires.
    const { startMockWorker } = await import('./mocks/browser');
    await startMockWorker();
  } catch (error) {
    // The game stays playable; ranking/history will surface their own error states.
    console.warn('Mock API unavailable — ranking and history are offline.', error);
  }

  await skinsReady.catch((error: unknown) => console.warn('Felt skins unavailable.', error));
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

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from './api/queryClient';
import { AppProvider } from './app/AppContext';
import { App } from './app/App';
import { getSharedFelt } from './ui/feltTexture';
import './ui/theme.css';

async function bootstrap() {
  getSharedFelt();
  try {
    // MSW is the backend in every environment, so it must be ready before the first query fires.
    const { startMockWorker } = await import('./mocks/browser');
    await startMockWorker();
  } catch (error) {
    // The game stays playable; ranking/history will surface their own error states.
    console.warn('Mock API unavailable — ranking and history are offline.', error);
  }

  const root = document.getElementById('root');
  if (!root) throw new Error('#root not found');
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <AppProvider>
          <App />
        </AppProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

void bootstrap();

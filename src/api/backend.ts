import { AxiosError, type InternalAxiosRequestConfig } from 'axios';

/** How long a request waits for a backend that is still starting before it counts as unreachable. */
export const BACKEND_PATIENCE_MS = 10_000;

let starting: Promise<unknown> = Promise.resolve();

/** The backend starts beside the game: only requests wait for it, never the menu. */
export function backendStarts(start: Promise<unknown>) {
  starting = start;
  start.catch(() => {}); // whoever sends a request hears about it
}

/**
 * Holds a request until the backend can answer. A worker that never comes up (its install can die halfway
 * on a bad connection) becomes an ordinary network error, which the screens and the outbox know how to handle.
 */
export async function awaitBackend(config: InternalAxiosRequestConfig, patience = BACKEND_PATIENCE_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The backend took too long to start')), patience);
  });
  try {
    await Promise.race([starting, late]);
    return config;
  } catch (error) {
    throw new AxiosError(error instanceof Error ? error.message : 'The backend is unavailable', AxiosError.ERR_NETWORK, config);
  } finally {
    clearTimeout(timer);
  }
}

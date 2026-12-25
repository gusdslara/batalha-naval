import { QueryClient } from '@tanstack/svelte-query';
import { isAxiosError } from 'axios';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The mocked API answers from this device, so being offline must not leave a query paused forever.
        networkMode: 'always',
        staleTime: 15_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // Don't retry client errors; retry network/5xx twice with backoff.
          if (isAxiosError(error) && error.response && error.response.status < 500) return false;
          return failureCount < 2;
        },
      },
      mutations: { networkMode: 'always' },
    },
  });
}

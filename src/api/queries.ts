import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { fetchHistory, fetchRanking, submitMatch } from './endpoints';
import type { HistoryQuery, RankingQuery } from './contracts';

export const queryKeys = {
  ranking: (q: RankingQuery) => ['ranking', q] as const,
  history: (q: HistoryQuery) => ['history', q] as const,
};

export function useRanking(query: RankingQuery) {
  return useQuery({
    queryKey: queryKeys.ranking(query),
    // The signal aborts superseded requests, so a slow page-1 response can't overwrite page 2.
    queryFn: ({ signal }) => fetchRanking(query, signal),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

export function useHistory(query: HistoryQuery) {
  return useQuery({
    queryKey: queryKeys.history(query),
    queryFn: ({ signal }) => fetchHistory(query, signal),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

export function useSubmitMatch() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['submitMatch'],
    mutationFn: submitMatch,
    // One quick automatic retry for transient failures (same Idempotency-Key, so never a duplicate);
    // anything longer is handled by the persistent outbox backoff.
    retry: (failureCount, error) => failureCount < 1 && (!isAxiosError(error) || !error.response || error.response.status >= 500),
    retryDelay: 800,
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: ['ranking'] }),
      client.invalidateQueries({ queryKey: ['history'] }),
    ]),
  });
}

import { createMutation, createQuery, keepPreviousData, useQueryClient } from '@tanstack/svelte-query';
import { isAxiosError } from 'axios';
import { fetchHistory, fetchRanking, submitMatch } from './endpoints';
import type { HistoryQuery, RankingQuery } from './contracts';

export const queryKeys = {
  ranking: (q: RankingQuery) => ['ranking', q] as const,
  history: (q: HistoryQuery) => ['history', q] as const,
};

export function createRankingQuery(getQuery: () => RankingQuery) {
  return createQuery(() => {
    const query = getQuery();
    return {
      queryKey: queryKeys.ranking(query),
      // The signal aborts superseded requests, so a slow page-1 response can't overwrite page 2.
      queryFn: ({ signal }) => fetchRanking(query, signal),
      placeholderData: keepPreviousData,
      refetchOnMount: 'always',
    };
  });
}

export function createHistoryQuery(getQuery: () => HistoryQuery) {
  return createQuery(() => {
    const query = getQuery();
    return {
      queryKey: queryKeys.history(query),
      queryFn: ({ signal }) => fetchHistory(query, signal),
      placeholderData: keepPreviousData,
      refetchOnMount: 'always',
    };
  });
}

export function createSubmitMatchMutation() {
  const client = useQueryClient();
  return createMutation(() => ({
    mutationKey: ['submitMatch'],
    mutationFn: submitMatch,
    retry: (failureCount, error) =>
      failureCount < 1 && (!isAxiosError(error) || !error.response || error.response.status >= 500),
    retryDelay: 800,
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['ranking'] }),
        client.invalidateQueries({ queryKey: ['history'] }),
      ]),
  }));
}

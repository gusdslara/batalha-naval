import { http } from './http';
import type { HistoryQuery, MatchRecord, Page, RankingEntry, RankingQuery, SubmitMatchResponse } from './contracts';

export async function fetchRanking(query: RankingQuery, signal?: AbortSignal): Promise<Page<RankingEntry>> {
  const { data } = await http.get<Page<RankingEntry>>('/ranking', { params: query, signal });
  return data;
}

export async function fetchHistory({ playerId, ...params }: HistoryQuery, signal?: AbortSignal): Promise<Page<MatchRecord>> {
  const { data } = await http.get<Page<MatchRecord>>(`/players/${encodeURIComponent(playerId)}/matches`, { params, signal });
  return data;
}

export async function submitMatch(record: MatchRecord): Promise<SubmitMatchResponse> {
  const { data } = await http.post<SubmitMatchResponse>('/matches', record, {
    headers: { 'Idempotency-Key': record.matchId },
  });
  return data;
}

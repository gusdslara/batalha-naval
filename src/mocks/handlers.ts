import { delay, http, HttpResponse, type HttpResponseResolver } from 'msw';
import type { ApiError, MatchRecord } from '../api/contracts';
import { API_TIMEOUT_MS } from '../api/http';
import { RULES_VERSION } from '../game/config/gameplay';
import { createRng } from '../game/simulation/random';
import { faultOf } from './checkRecord';
import { emptyPage, insertMatch, queryHistory, queryRanking } from './db';
import { consumeScenarioParam, readLabState, type ScenarioId } from './scenarios';

const BASE_LATENCY_MS = 120;
consumeScenarioParam();
let latencyRng = createRng(readLabState().seed);

/** Called by the Network Lab when the scenario or seed changes. */
export function reseedLatency(seed: number) {
  latencyRng = createRng(seed);
}

const error = (status: number, code: string, message: string) =>
  HttpResponse.json<ApiError>({ code, message }, { status });

/** Applies the active scenario. Returns a response to short-circuit, or undefined to continue normally. */
async function applyScenario(kind: 'ranking' | 'history' | 'submit'): Promise<Response | undefined> {
  const scenario: ScenarioId = readLabState().scenario;
  switch (scenario) {
    case 'slow':
      await delay(1500);
      return undefined;
    case 'out-of-order':
      await delay(100 + Math.floor(latencyRng() * 1900));
      return undefined;
    case 'timeout':
      await delay(API_TIMEOUT_MS + 2000);
      return undefined;
    case 'network-error':
      return HttpResponse.error();
    case 'server-error':
      return error(500, 'internal_error', 'The harbour master is unavailable.');
    case 'bad-request':
      return error(400, 'bad_request', 'The request was rejected.');
    case 'ranking-fail':
      return kind === 'ranking' ? error(503, 'unavailable', 'Ranking is temporarily unavailable.') : undefined;
    case 'history-fail':
      return kind === 'history' ? error(503, 'unavailable', 'Match history is temporarily unavailable.') : undefined;
    case 'offline-on-submit':
      return kind === 'submit' ? HttpResponse.error() : undefined;
    default:
      await delay(BASE_LATENCY_MS);
      return undefined;
  }
}

const intParam = (url: URL, name: string, fallback: number) => {
  const value = Number(url.searchParams.get(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const getRanking: HttpResponseResolver = async ({ request }) => {
  const short = await applyScenario('ranking');
  if (short) return short;
  const url = new URL(request.url);
  const pageSize = Math.min(intParam(url, 'pageSize', 10), 50);
  if (readLabState().scenario === 'empty') return HttpResponse.json(emptyPage(pageSize));
  const config = { sessionTimeSec: intParam(url, 'sessionTimeSec', 120), spawnIntervalSec: intParam(url, 'spawnIntervalSec', 3) };
  return HttpResponse.json(queryRanking(config, intParam(url, 'page', 1), pageSize, intParam(url, 'rulesVersion', RULES_VERSION)));
};

const getHistory: HttpResponseResolver<{ playerId: string }> = async ({ request, params }) => {
  const short = await applyScenario('history');
  if (short) return short;
  const url = new URL(request.url);
  const pageSize = Math.min(intParam(url, 'pageSize', 10), 50);
  if (readLabState().scenario === 'empty') return HttpResponse.json(emptyPage(pageSize));
  return HttpResponse.json(queryHistory(params.playerId, intParam(url, 'page', 1), pageSize));
};

const postMatch: HttpResponseResolver = async ({ request }) => {
  const scenario = readLabState().scenario;
  if (scenario !== 'timeout-after-save') {
    const short = await applyScenario('submit');
    if (short) return short;
  }
  const body = (await request.json()) as MatchRecord;
  const key = request.headers.get('Idempotency-Key');
  if (!key || key !== body.matchId) return error(400, 'missing_idempotency_key', 'Idempotency-Key must match matchId.');
  const fault = faultOf(body);
  if (fault) return error(422, fault, 'This record cannot be true.');
  const result = insertMatch(body);
  if (scenario === 'timeout-after-save') {
    // The record is stored, but the client never sees the response: its retry must not duplicate it.
    await delay(API_TIMEOUT_MS + 2000);
  }
  return HttpResponse.json(result, { status: result.duplicate ? 200 : 201 });
};

export const handlers = [
  http.get('/api/ranking', getRanking),
  http.get('/api/players/:playerId/matches', getHistory),
  http.post('/api/matches', postMatch),
];

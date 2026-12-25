/** Reproducible network scenarios for the ranking/history APIs (selected in the Network Lab). */
export const SCENARIOS = {
  success: 'Success — seeded fixtures, multiple pages',
  empty: 'Empty lists',
  slow: 'Slow responses (1.5 s)',
  'out-of-order': 'Variable latency — responses may arrive out of order',
  timeout: 'Every request times out',
  'network-error': 'Connection failure',
  'server-error': 'HTTP 500 on every request',
  'bad-request': 'HTTP 400 on every request',
  'ranking-fail': 'Ranking query fails, history works',
  'history-fail': 'History query fails, ranking works',
  'timeout-after-save': 'Submit is stored, then the response times out',
  'offline-on-submit': 'Submit unavailable (match stays pending)',
} as const;

export type ScenarioId = keyof typeof SCENARIOS;

export interface NetworkLabState {
  scenario: ScenarioId;
  /** Seed for variable latency, so out-of-order runs are reproducible. */
  seed: number;
}

const KEY = 'pirate-battle:network-lab:v1';
export const DEFAULT_LAB: NetworkLabState = { scenario: 'success', seed: 7 };

export function isScenario(value: unknown): value is ScenarioId {
  return typeof value === 'string' && Object.hasOwn(SCENARIOS, value);
}

/** Used when storage is blocked, so the lab still works for this session. */
let memory: NetworkLabState | null = null;

export function readLabState(): NetworkLabState {
  let stored: Partial<NetworkLabState> | null = memory;
  try {
    stored = (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<NetworkLabState> | null) ?? memory;
  } catch {
    /* storage unavailable or damaged: keep the value in memory */
  }
  const state = { ...DEFAULT_LAB, ...stored };
  return isScenario(state.scenario) ? state : DEFAULT_LAB;
}

export function writeLabState(state: NetworkLabState): void {
  memory = { ...state };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

/**
 * ?scenario=... lets testers and the README link straight into a scenario. It is applied once and then
 * leaves the address, so the Network Lab can change or reset it afterwards.
 */
export function consumeScenarioParam(): void {
  if (typeof location === 'undefined') return;
  const url = new URL(location.href);
  const scenario = url.searchParams.get('scenario');
  if (scenario === null) return;
  if (isScenario(scenario)) writeLabState({ ...readLabState(), scenario });
  url.searchParams.delete('scenario');
  history.replaceState(history.state, '', url);
}

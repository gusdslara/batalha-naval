import { compareRanking, sameConfig, type MatchConfig, type MatchRecord, type Page, type RankingEntry } from '../api/contracts';
import { createRng } from '../game/simulation/random';

/** Server-side store for the mocked API, persisted in localStorage so confirmed records survive refresh. */
const KEY = 'pirate-battle:mock-db:v1';

const FIXTURE_NAMES = [
  'Anne Bonny', 'Calico Jack', 'Grace O’Malley', 'Black Bart', 'Ching Shih', 'Henry Every', 'Mary Read',
  'Stede Bonnet', 'Edward Low', 'Jeanne de Clisson', 'Olivier Levasseur', 'Sayyida al Hurra',
];
const FIXTURE_CONFIGS: MatchConfig[] = [
  { sessionTimeSec: 120, spawnIntervalSec: 3 },
  { sessionTimeSec: 60, spawnIntervalSec: 2 },
  { sessionTimeSec: 180, spawnIntervalSec: 4 },
];

/** Deterministic fixtures: other captains, generated from a fixed seed. */
export function buildFixtures(seed = 1337): MatchRecord[] {
  const rng = createRng(seed);
  const base = Date.UTC(2026, 9, 1);
  const records: MatchRecord[] = [];
  FIXTURE_NAMES.forEach((name, p) => {
    for (const config of FIXTURE_CONFIGS) {
      for (let i = 0; i < 2; i++) {
        const destroyed = rng() < 0.3;
        const durationMs = destroyed ? Math.round(config.sessionTimeSec * 1000 * (0.4 + rng() * 0.5)) : config.sessionTimeSec * 1000;
        records.push({
          matchId: `fixture-${p}-${config.sessionTimeSec}-${config.spawnIntervalSec}-${i}`,
          playerId: `fixture-player-${p}`,
          playerName: name,
          endedAt: new Date(base + Math.floor(rng() * 40 * 86_400_000)).toISOString(),
          score: Math.floor(rng() * (config.sessionTimeSec / 4)),
          durationMs,
          endReason: destroyed ? 'destroyed' : 'time_up',
          config,
        });
      }
    }
  });
  return records;
}

interface DbShape {
  records: MatchRecord[];
}

function load(): DbShape {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DbShape;
  } catch {
    /* fall through to fixtures */
  }
  return { records: buildFixtures() };
}

let db: DbShape = load();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage unavailable: data lives for this session only */
  }
}

export function resetDb(): void {
  db = { records: buildFixtures() };
  persist();
}

/** Idempotent insert keyed by matchId. */
export function insertMatch(record: MatchRecord): { record: MatchRecord; duplicate: boolean } {
  const existing = db.records.find((r) => r.matchId === record.matchId);
  if (existing) return { record: existing, duplicate: true };
  db.records.push(record);
  persist();
  return { record, duplicate: false };
}

function paginate<T>(all: T[], page: number, pageSize: number): Page<T> {
  const totalPages = Math.max(1, Math.ceil(all.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: all.slice((safePage - 1) * pageSize, safePage * pageSize),
    page: safePage,
    pageSize,
    totalItems: all.length,
    totalPages,
  };
}

export function queryRanking(config: MatchConfig, page: number, pageSize: number): Page<RankingEntry> {
  const sorted = db.records.filter((r) => sameConfig(r.config, config)).sort(compareRanking);
  const entries = sorted.map<RankingEntry>((r, i) => ({
    rank: i + 1,
    matchId: r.matchId,
    playerId: r.playerId,
    playerName: r.playerName,
    score: r.score,
    durationMs: r.durationMs,
    endedAt: r.endedAt,
  }));
  return paginate(entries, page, pageSize);
}

export function queryHistory(playerId: string, page: number, pageSize: number): Page<MatchRecord> {
  const mine = db.records
    .filter((r) => r.playerId === playerId)
    .sort((a, b) => b.endedAt.localeCompare(a.endedAt) || a.matchId.localeCompare(b.matchId));
  return paginate(mine, page, pageSize);
}

export const emptyPage = <T,>(pageSize: number): Page<T> => ({ items: [], page: 1, pageSize, totalItems: 0, totalPages: 1 });

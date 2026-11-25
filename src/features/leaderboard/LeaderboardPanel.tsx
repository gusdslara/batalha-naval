import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useApp } from '../../app/appState';
import { useHistory, useRanking } from '../../api/queries';
import { Button } from '../../ui/Button';
import { formatDate, formatDuration } from '../../ui/format';
import styles from './LeaderboardPanel.module.css';

export type LeaderboardTab = 'ranking' | 'history';
const PAGE_SIZE = 8;

const errorMessage = (error: unknown) =>
  isAxiosError(error) ? (error.code === 'ECONNABORTED' ? 'The request timed out.' : 'The harbour could not be reached.') : 'Something went wrong.';

export function LeaderboardPanel({ tab, onTabChange }: { tab: LeaderboardTab; onTabChange: (tab: LeaderboardTab) => void }) {
  return (
    <section id="captains-log" className={`felt ${styles.panel}`} aria-label="Captain's log">
      <div role="tablist" className={styles.tablist} aria-label="Captain's log">
        {(['ranking', 'history'] as const).map((t) => (
          <button
            key={t}
            id={`tab-${t}`}
            role="tab"
            type="button"
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            tabIndex={tab === t ? 0 : -1}
            className={styles.tab}
            onClick={() => onTabChange(t)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = tab === 'ranking' ? 'history' : 'ranking';
                onTabChange(next);
                document.getElementById(`tab-${next}`)?.focus();
              }
            }}
          >
            {t === 'ranking' ? 'Ranking' : 'Match History'}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className={styles.tabpanel}>
        {tab === 'ranking' ? <RankingTable /> : <HistoryTable />}
      </div>
    </section>
  );
}

function Pager({ page, totalPages, onPage, busy }: { page: number; totalPages: number; onPage: (p: number) => void; busy: boolean }) {
  return (
    <nav className={styles.pager} aria-label="Pagination">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span aria-live="polite">Page {page} of {totalPages}{busy ? ' · updating' : ''}</span>
      <Button variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}

const PRESETS = [
  { sessionTimeSec: 120, spawnIntervalSec: 3 },
  { sessionTimeSec: 60, spawnIntervalSec: 2 },
  { sessionTimeSec: 180, spawnIntervalSec: 4 },
];

function RankingTable() {
  const { settings, player } = useApp();
  const [page, setPage] = useState(1);
  const options = PRESETS.some((p) => p.sessionTimeSec === settings.sessionTimeSec && p.spawnIntervalSec === settings.spawnIntervalSec)
    ? PRESETS
    : [{ ...settings }, ...PRESETS];
  const [config, setConfig] = useState(() => ({ sessionTimeSec: settings.sessionTimeSec, spawnIntervalSec: settings.spawnIntervalSec }));
  const query = useRanking({ page, pageSize: PAGE_SIZE, ...config });
  const filter = (
    <label className={styles.filter}>
      Setup
      <select
        value={`${config.sessionTimeSec}/${config.spawnIntervalSec}`}
        onChange={(e) => {
          const [s, p] = e.target.value.split('/').map(Number);
          setConfig({ sessionTimeSec: s!, spawnIntervalSec: p! });
          setPage(1);
        }}
      >
        {options.map((o) => (
          <option key={`${o.sessionTimeSec}/${o.spawnIntervalSec}`} value={`${o.sessionTimeSec}/${o.spawnIntervalSec}`}>
            {o.sessionTimeSec}s session · {o.spawnIntervalSec}s spawns
            {o.sessionTimeSec === settings.sessionTimeSec && o.spawnIntervalSec === settings.spawnIntervalSec ? ' (yours)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
  if (query.isPending) return <>{filter}<p className={styles.state} role="status">Loading ranking…</p></>;
  if (query.isError) return <>{filter}<ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} /></>;
  const data = query.data;
  return (
    <>
      {filter}
      <p className={styles.caption}>Only matches with the same setup are compared. Ties: fewer seconds, then earlier finish.</p>
      {data.items.length === 0 ? (
        <p className={styles.state}>No matches with this configuration yet.</p>
      ) : (
        <table className={styles.table} aria-label="Ranking">
          <thead>
            <tr><th scope="col">#</th><th scope="col">Captain</th><th scope="col">Score</th><th scope="col">Time</th></tr>
          </thead>
          <tbody>
            {data.items.map((row) => (
              <tr key={row.matchId} aria-current={row.playerId === player.playerId ? 'true' : undefined}>
                <td>{row.rank}</td><td>{row.playerName}</td><td>{row.score}</td><td>{formatDuration(row.durationMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={Math.min(page, data.totalPages)} totalPages={data.totalPages} onPage={setPage} busy={query.isFetching} />
    </>
  );
}

function HistoryTable() {
  const { player } = useApp();
  const [page, setPage] = useState(1);
  const query = useHistory({ playerId: player.playerId, page, pageSize: PAGE_SIZE });
  if (query.isPending) return <p className={styles.state} role="status">Loading match history…</p>;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />;
  const data = query.data;
  return (
    <>
      {data.items.length === 0 ? (
        <p className={styles.state}>No completed matches yet. Set sail!</p>
      ) : (
        <table className={styles.table} aria-label="Match history">
          <thead>
            <tr><th scope="col">Date</th><th scope="col">Score</th><th scope="col">Time</th><th scope="col">Result</th><th scope="col">Setup</th></tr>
          </thead>
          <tbody>
            {data.items.map((row) => (
              <tr key={row.matchId}>
                <td>{formatDate(row.endedAt)}</td><td>{row.score}</td><td>{formatDuration(row.durationMs)}</td>
                <td>{row.endReason === 'time_up' ? 'Time up' : 'Sunk'}</td>
                <td>{row.config.sessionTimeSec}s / {row.config.spawnIntervalSec}s</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={Math.min(page, data.totalPages)} totalPages={data.totalPages} onPage={setPage} busy={query.isFetching} />
    </>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className={styles.state}>
      <p>{message}</p>
      <Button variant="secondary" onClick={onRetry}>Try again</Button>
    </div>
  );
}

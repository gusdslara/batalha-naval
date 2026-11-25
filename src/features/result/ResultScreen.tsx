import { useApp } from '../../app/appState';
import { Button } from '../../ui/Button';
import { RecordStatus } from '../records/RecordStatus';
import { formatDuration } from '../../ui/format';
import styles from './ResultScreen.module.css';


export function ResultScreen() {
  const { lastResult, startMatch, navigate } = useApp();
  if (!lastResult) {
    return (
      <section className={`felt ${styles.panel}`}>
        <p>No completed match yet.</p>
        <Button onClick={() => navigate('menu')}>Main Menu</Button>
      </section>
    );
  }
  const { record } = lastResult;
  const won = record.endReason === 'time_up';
  return (
    <section className={`felt ${styles.panel}`} aria-labelledby="result-title">
      <h1 id="result-title" className={styles.title}>{won ? 'Time up!' : 'Ship sunk!'}</h1>
      <p className={styles.reason}>{won ? 'You held the seas until the final bell.' : 'Your ship went down before the bell.'}</p>
      <dl className={styles.stats}>
        <div>
          <dt>Score</dt>
          <dd data-testid="result-score">{record.score}</dd>
        </div>
        <div>
          <dt>Time played</dt>
          <dd data-testid="result-duration">{formatDuration(record.durationMs)}</dd>
        </div>
        <div>
          <dt>Ended by</dt>
          <dd data-testid="result-reason">{won ? 'Time up' : 'Destroyed'}</dd>
        </div>
      </dl>
      <p className={styles.setup}>
        Setup: {record.config.sessionTimeSec}s session · {record.config.spawnIntervalSec}s spawns
      </p>
      <RecordStatus matchId={record.matchId} />
      <div className={styles.actions}>
        <Button onClick={startMatch} autoFocus>Play Again</Button>
        <Button variant="secondary" onClick={() => navigate('menu')}>Main Menu</Button>
      </div>
    </section>
  );
}

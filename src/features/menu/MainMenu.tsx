import { useState, useSyncExternalStore } from 'react';
import titleUrl from '../../../assets/png/default/ui/menu/title_pirate_battle.png';
import { useApp } from '../../app/appState';
import { audio } from '../../game/audio/AudioEngine';
import { Button } from '../../ui/Button';
import { ControlsGuide } from './ControlsGuide';
import { LeaderboardPanel, type LeaderboardTab } from '../leaderboard/LeaderboardPanel';
import { NetworkLab } from '../network-lab/NetworkLab';
import { outbox, outboxStore } from '../records/outbox';
import { formatDuration } from '../../ui/format';
import styles from './MainMenu.module.css';

export function MainMenu() {
  const { navigate, startMatch, lastResult, player } = useApp();
  const [tab, setTab] = useState<LeaderboardTab | null>(null);
  const [labOpen, setLabOpen] = useState(false);
  const pending = useSyncExternalStore(outboxStore.subscribe, outboxStore.getSnapshot).entries.length;

  const toggle = (next: LeaderboardTab) => {
    audio.play(tab === next ? 'ui_close' : 'ui_open', { pitchJitter: 0 });
    setTab(tab === next ? null : next);
  };

  return (
    <div className={styles.layout}>
      <section className={`felt ${styles.panel}`} aria-labelledby="menu-title">
        <h1 id="menu-title" className={styles.title}>
          <img src={titleUrl} alt="Pirate Battle" width={384} height={128} />
        </h1>
        <p className={styles.tagline}>Ahoy, {player.playerName}</p>
        <div className={styles.actions}>
          <Button onClick={startMatch}>Play</Button>
          <Button onClick={() => navigate('options')}>Options</Button>
        </div>
        <div className={styles.tabs} role="group" aria-label="Captain's log">
          <Button variant="secondary" aria-expanded={tab === 'ranking'} aria-controls="captains-log" onClick={() => toggle('ranking')}>
            Ranking
          </Button>
          <Button variant="secondary" aria-expanded={tab === 'history'} aria-controls="captains-log" onClick={() => toggle('history')}>
            Match History
          </Button>
        </div>
        {lastResult && (
          <p className={styles.lastVoyage} data-testid="last-voyage">
            Last voyage: <strong>{lastResult.record.score}</strong> sunk in {formatDuration(lastResult.record.durationMs)} ·{' '}
            {lastResult.record.endReason === 'time_up' ? 'time up' : 'destroyed'}
          </p>
        )}
        {pending > 0 && (
          <div className={styles.pending} role="status">
            <span>{pending === 1 ? '1 match waiting to sync' : `${pending} matches waiting to sync`}</span>
            <button type="button" className={styles.linkButton} onClick={() => outbox.retryAll()}>Retry now</button>
          </div>
        )}
        <ControlsGuide />
        <button type="button" className={styles.labButton} onClick={() => setLabOpen(true)}>
          Network Lab
        </button>
      </section>
      {tab && <LeaderboardPanel tab={tab} onTabChange={setTab} />}
      {labOpen && <NetworkLab onClose={() => setLabOpen(false)} />}
    </div>
  );
}

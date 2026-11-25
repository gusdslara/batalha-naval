import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../app/appState';
import { loadGameAssets, type GameAssets } from '../../game/assets/loadGameAssets';
import { audio, GAME_SOUNDS } from '../../game/audio/AudioEngine';
import { Button } from '../../ui/Button';
import { Battle } from './Battle';
import styles from './GameScreen.module.css';

type LoadState = { status: 'loading'; progress: number } | { status: 'error'; message: string } | { status: 'ready'; assets: GameAssets };

/** Loads (or reuses) match assets before combat starts; failures are recoverable with a retry. */
export function GameScreen() {
  const { navigate, matchNonce } = useApp();
  const [state, setState] = useState<LoadState>({ status: 'loading', progress: 0 });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    audio.preload(GAME_SOUNDS);
    loadGameAssets((progress) => active && setState((s) => (s.status === 'loading' ? { status: 'loading', progress } : s)))
      .then((assets) => active && setState({ status: 'ready', assets }))
      .catch((error: unknown) => {
        console.warn('Asset loading failed', error);
        if (active) setState({ status: 'error', message: 'Some ship and island graphics could not be loaded. Check your connection and try again.' });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading', progress: 0 });
    setAttempt((n) => n + 1);
  }, []);

  if (state.status === 'ready') return <Battle key={matchNonce} assets={state.assets} />;

  return (
    <div className={styles.loading}>
      <section className={`felt ${styles.loadingPanel}`} aria-labelledby="loading-title">
        <h1 id="loading-title" className={styles.loadingTitle}>{state.status === 'error' ? 'Rough seas' : 'Hoisting the sails'}</h1>
        {state.status === 'loading' ? (
          <>
            <div
              className={styles.progress}
              role="progressbar"
              aria-label="Loading match assets"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(state.progress * 100)}
            >
              <span style={{ width: `${Math.round(state.progress * 100)}%` }} />
            </div>
            <p className={styles.loadingText}>Loading ships and islands… {Math.round(state.progress * 100)}%</p>
          </>
        ) : (
          <div role="alert" className={styles.loadingError}>
            <p>{state.message}</p>
            <Button onClick={retry} autoFocus>Try again</Button>
            <Button variant="secondary" onClick={() => navigate('menu')}>Main Menu</Button>
          </div>
        )}
      </section>
    </div>
  );
}

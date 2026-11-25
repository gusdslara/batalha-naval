import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useApp } from '../../app/appState';
import type { GameAssets } from '../../game/assets/loadGameAssets';
import { audio } from '../../game/audio/AudioEngine';
import { bindTestApi, FIXED_SEED, START_MANUAL } from '../../game/bridge/testApi';
import { createMatchConfig } from '../../game/config/gameplay';
import { GameSession, type MatchSummary } from '../../game/GameSession';
import { usePixiApp } from '../../game/renderer/usePixiApp';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { Hud } from './Hud';
import { PauseDialog } from './PauseDialog';
import { TouchControls } from './TouchControls';
import { RotateOverlay } from './RotateOverlay';
import styles from './GameScreen.module.css';

const END_BANNER_MS = 1600;

/** One live match: creates the Pixi app + GameSession and tears everything down on unmount. */
export function Battle({ assets }: { assets: GameAssets }) {
  const { settings, recordMatch, navigate, startMatch } = useApp();
  const hostRef = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = useReducedMotion();
  // Snapshot taken once per match: later option changes only affect the next match.
  const [config] = useState(() => createMatchConfig(settings));
  const [seed] = useState(() => FIXED_SEED ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const recordRef = useRef(recordMatch);
  const navigateRef = useRef(navigate);
  useEffect(() => {
    recordRef.current = recordMatch;
    navigateRef.current = navigate;
  });

  usePixiApp(
    hostRef,
    (app) => {
      let endTimer = 0;
      const created = new GameSession({
        app,
        assets,
        config,
        seed,
        reducedMotion,
        onEnded: (summary: MatchSummary) => {
          recordRef.current(summary);
          endTimer = window.setTimeout(() => navigateRef.current('result'), END_BANNER_MS);
        },
      });
      if (START_MANUAL) created.setManualClock(true);
      created.start();
      setSession(created);
      bindTestApi(created);
      return {
        resize: (w, h) => created.resize(w, h),
        destroy: () => {
          window.clearTimeout(endTimer);
          bindTestApi(null);
          created.destroy();
          setSession(null);
        },
      };
    },
    () => setFailed(true),
  );

  return (
    <div className={styles.screen}>
      <div ref={hostRef} className={styles.canvasHost} />
      {failed && (
        <div role="alert" className={styles.fatal}>
          <p>Your browser could not start the renderer (WebGL is required).</p>
          <button type="button" onClick={() => navigate('menu')}>Main Menu</button>
        </div>
      )}
      {session && <MatchUi session={session} onRestart={startMatch} onQuit={() => navigate('menu')} />}
    </div>
  );
}

function MatchUi({ session, onRestart, onQuit }: { session: GameSession; onRestart: () => void; onQuit: () => void }) {
  const hud = useSyncExternalStore(session.store.subscribe, session.store.getSnapshot);
  const pause = useCallback(() => session.pause('manual'), [session]);
  const resume = useCallback(() => {
    audio.unlock();
    session.resume();
  }, [session]);

  return (
    <>
      <Hud hud={hud} onPause={pause} />
      <TouchControls session={session} hud={hud} />
      {hud.phase === 'paused' && <PauseDialog reason={hud.pauseReason} onResume={resume} onRestart={onRestart} onQuit={onQuit} />}
      {hud.phase === 'ended' && (
        <div className={styles.endBanner} aria-hidden="true">
          <span className="felt">{hud.endReason === 'time_up' ? 'Time up!' : 'Sunk!'}</span>
        </div>
      )}
      <RotateOverlay onPortrait={() => session.pause('orientation')} />
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {hud.announcement}
      </p>
    </>
  );
}

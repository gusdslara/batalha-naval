import { useEffect, useSyncExternalStore } from 'react';
import styles from './GameScreen.module.css';

const QUERY = '(orientation: portrait) and (pointer: coarse)';

/** Mobile supports landscape only: in portrait the match pauses and asks to rotate. */
export function RotateOverlay({ onPortrait }: { onPortrait: () => void }) {
  const portrait = useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener('change', notify);
      return () => mq.removeEventListener('change', notify);
    },
    () => window.matchMedia(QUERY).matches,
  );
  useEffect(() => {
    if (portrait) onPortrait();
  }, [portrait, onPortrait]);
  if (!portrait) return null;
  return (
    <div className={styles.rotate} role="alert">
      <div className="felt">
        <p><strong>Turn your device sideways</strong></p>
        <p>Pirate Battle is played in landscape.</p>
      </div>
    </div>
  );
}

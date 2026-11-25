import { iconFireFront, iconFireLeft, iconFireRight, iconForward, iconTurnLeft, iconTurnRight } from '../../ui/icons';
import styles from './MainMenu.module.css';

const KEYS: Array<{ keys: string[]; action: string }> = [
  { keys: ['W', '↑'], action: 'Sail forward' },
  { keys: ['A', 'D'], action: 'Turn port / starboard' },
  { keys: ['Space'], action: 'Bow cannon' },
  { keys: ['Q', 'E'], action: 'Port / starboard broadside' },
  { keys: ['P', 'Esc'], action: 'Pause' },
];

const TOUCH: Array<{ icons: string[]; action: string }> = [
  { icons: [iconTurnLeft, iconForward, iconTurnRight], action: 'Helm (left thumb): turn and sail' },
  { icons: [iconFireLeft, iconFireFront, iconFireRight], action: 'Cannons (right thumb): port, bow, starboard' },
];

/** Shows the controls for the device in hand: keyboard keys, or the on-screen touch layout. */
export function ControlsGuide() {
  return (
    <section className={styles.controls} aria-labelledby="controls-title">
      <h2 id="controls-title" className={styles.controlsTitle}>Controls</h2>
      <dl className={styles.keyboardOnly}>
        {KEYS.map(({ keys, action }) => (
          <div key={action} className={styles.controlRow}>
            <dt>
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <dl className={styles.touchOnly}>
        {TOUCH.map(({ icons, action }) => (
          <div key={action} className={styles.controlRow}>
            <dt>
              {icons.map((src) => (
                <img key={src} src={src} alt="" width={22} height={22} />
              ))}
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.touchHint}>Steer and fire at the same time. Turn your phone sideways to play.</p>
    </section>
  );
}

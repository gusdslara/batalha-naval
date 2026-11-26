import { memo, type CSSProperties } from 'react';
import type { HudState } from '../../game/GameSession';
import { iconFireFront, iconFireLeft, iconFireRight, iconHeart, iconPause, iconScore, iconTime } from '../../ui/icons';
import styles from './Hud.module.css';

const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * Semantic HUD. It re-renders only when a displayed value changes (score, whole seconds, health,
 * weapon readiness, phase), never per frame. Health bars over the ships are drawn in PixiJS.
 */
export const Hud = memo(function Hud({ hud, onPause }: { hud: HudState; onPause: () => void }) {
  const ratio = Math.max(0, hud.hp / hud.maxHp);
  const tone = ratio > 0.5 ? 'good' : ratio > 0.25 ? 'warn' : 'bad';
  return (
    <header className={styles.hud} aria-label="Match status">
      <div className={`felt ${styles.health}`} data-tone={tone}>
        <img src={iconHeart} alt="" width={32} height={32} />
        <div className={styles.healthBar} role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={hud.maxHp} aria-valuenow={hud.hp}>
          <span style={{ transform: `scaleX(${ratio})` }} />
        </div>
        <span className={styles.value} data-testid="hud-health">{hud.hp} / {hud.maxHp}</span>
      </div>

      <div className={styles.right}>
        <div className={`felt ${styles.counter}`}>
          <img src={iconScore} alt="" width={28} height={28} />
          <span className="visually-hidden">Score</span>
          <span key={hud.score} className={`${styles.value} ${styles.bump}`} data-testid="hud-score">{hud.score}</span>
        </div>
        <div className={`felt ${styles.counter}`} data-warning={hud.remainingSec <= 10 || undefined}>
          <img src={iconTime} alt="" width={28} height={28} />
          <span className="visually-hidden">Time left</span>
          <span className={styles.value} data-testid="hud-time">
            <time dateTime={`PT${hud.remainingSec}S`}>{formatClock(hud.remainingSec)}</time>
          </span>
        </div>
        <button type="button" className={`felt ${styles.pause}`} onClick={onPause} aria-label="Pause game" disabled={hud.phase !== 'running'}>
          <img src={iconPause} alt="" width={30} height={30} />
        </button>
      </div>

      <ul className={styles.weapons} aria-label="Cannons">
        <WeaponBadge icon={iconFireLeft} label="Port broadside (Q)" ready={hud.weaponsReady.left} serial={hud.fireSerial.left} duration={hud.cooldownSec.left} paused={hud.phase !== 'running'} />
        <WeaponBadge icon={iconFireFront} label="Bow cannon (Space)" ready={hud.weaponsReady.front} serial={hud.fireSerial.front} duration={hud.cooldownSec.front} paused={hud.phase !== 'running'} />
        <WeaponBadge icon={iconFireRight} label="Starboard broadside (E)" ready={hud.weaponsReady.right} serial={hud.fireSerial.right} duration={hud.cooldownSec.right} paused={hud.phase !== 'running'} />
      </ul>
    </header>
  );
});

function WeaponBadge({ icon, label, ready, serial, duration, paused }: { icon: string; label: string; ready: boolean; serial: number; duration: number; paused: boolean }) {
  return (
    <li className={styles.weapon} data-ready={ready} data-paused={paused || undefined} aria-label={`${label}: ${ready ? 'ready' : 'reloading'}`}>
      <img src={icon} alt="" width={26} height={26} />
      {!ready && <span key={serial} className={styles.reload} style={{ '--reload': `${duration}s` } as CSSProperties} />}
    </li>
  );
}

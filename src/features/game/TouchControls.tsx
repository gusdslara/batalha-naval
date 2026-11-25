import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { GameSession, HudState } from '../../game/GameSession';
import type { Control } from '../../game/input/bindings';
import { CONTROL_LABELS } from '../../game/input/bindings';
import { iconFireFront, iconFireLeft, iconFireRight, iconForward, iconTurnLeft, iconTurnRight } from '../../ui/icons';
import styles from './TouchControls.module.css';

const HELM: Array<{ control: Control; icon: string }> = [
  { control: 'turnLeft', icon: iconTurnLeft },
  { control: 'forward', icon: iconForward },
  { control: 'turnRight', icon: iconTurnRight },
];
const GUNS: Array<{ control: Control; icon: string; slot: 'left' | 'front' | 'right' }> = [
  { control: 'fireLeft', icon: iconFireLeft, slot: 'left' },
  { control: 'fireFront', icon: iconFireFront, slot: 'front' },
  { control: 'fireRight', icon: iconFireRight, slot: 'right' },
];

/**
 * Multi-touch controls: each button tracks its own pointer (pointer capture), so the player can
 * steer and fire at the same time. Buttons are hidden on fine pointers (mouse/keyboard).
 */
export function TouchControls({ session, hud }: { session: GameSession; hud: HudState }) {
  const pressed = useRef(new Map<number, Control>());

  useEffect(() => {
    const held = pressed.current;
    return () => {
      for (const control of held.values()) session.setTouchControl(control, false);
      held.clear();
    };
  }, [session]);

  const down = (control: Control) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.current.set(event.pointerId, control);
    session.setTouchControl(control, true);
  };
  const up = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const control = pressed.current.get(event.pointerId);
    if (!control) return;
    pressed.current.delete(event.pointerId);
    if (![...pressed.current.values()].includes(control)) session.setTouchControl(control, false);
  };

  const button = (control: Control, icon: string, extra?: { ready: boolean }) => (
    <button
      key={control}
      type="button"
      className={styles.button}
      data-control={control}
      data-ready={extra ? extra.ready : undefined}
      aria-label={CONTROL_LABELS[control]}
      tabIndex={-1}
      disabled={hud.phase !== 'running'}
      onPointerDown={down(control)}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <img src={icon} alt="" width={30} height={30} draggable={false} />
    </button>
  );

  return (
    <div className={styles.controls} data-testid="touch-controls">
      <div className={styles.cluster} role="group" aria-label="Helm">
        {HELM.map(({ control, icon }) => button(control, icon))}
      </div>
      <div className={styles.cluster} role="group" aria-label="Cannons">
        {GUNS.map(({ control, icon, slot }) => button(control, icon, { ready: hud.weaponsReady[slot] }))}
      </div>
    </div>
  );
}

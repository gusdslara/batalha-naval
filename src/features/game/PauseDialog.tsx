import { useState } from 'react';
import type { PauseReason } from '../../game/GameSession';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';
import styles from './GameScreen.module.css';

const REASONS: Record<PauseReason, string> = {
  manual: 'The battle is on hold. Take a breath, captain.',
  focus: 'The game paused because the window lost focus.',
  hidden: 'The game paused because the tab was hidden.',
  orientation: 'The game paused while the device was in portrait. Turn it sideways to continue.',
};

export function PauseDialog({ reason, onResume, onRestart, onQuit }: {
  reason: PauseReason | null;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const [confirmQuit, setConfirmQuit] = useState(false);
  return (
    <Modal
      title="Paused"
      onCancel={onResume}
      describedBy="pause-reason"
      onKeyDown={(event) => {
        if (event.code === 'KeyP' && !event.repeat) {
          event.preventDefault();
          // Resuming re-enables the game's window key listener; stop this same keypress from
          // reaching it, or it would immediately pause the game again.
          event.stopPropagation();
          onResume();
        }
      }}
    >
      <p id="pause-reason" className={styles.dialogText}>{REASONS[reason ?? 'manual']}</p>
      <div className={styles.dialogActions}>
        <Button onClick={onResume} autoFocus>Resume</Button>
        <Button variant="secondary" onClick={onRestart}>Restart</Button>
        {confirmQuit ? (
          <div role="group" aria-label="Confirm leaving the match" className={styles.confirm}>
            <p>Leave the battle? This match won’t be recorded.</p>
            <Button variant="secondary" onClick={onQuit}>Leave</Button>
            <Button variant="secondary" onClick={() => setConfirmQuit(false)}>Stay</Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirmQuit(true)}>Main Menu</Button>
        )}
      </div>
    </Modal>
  );
}

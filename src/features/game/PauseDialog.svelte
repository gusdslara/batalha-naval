<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import type { PauseReason } from '../../game/GameSession';
  import Button from '../../ui/Button.svelte';
  import Modal from '../../ui/Modal.svelte';
  import styles from './PauseDialog.module.css';

  let {
    reason,
    onResume,
    onRestart,
    onQuit,
  }: {
    reason: PauseReason | null;
    onResume: () => void;
    onRestart: () => void;
    onQuit: () => void;
  } = $props();

  const reasonText = $derived(
    reason === 'focus'
      ? i18n.t.game.pauseFocus
      : reason === 'hidden'
        ? i18n.t.game.pauseHidden
        : reason === 'orientation'
          ? i18n.t.game.pauseOrientation
          : i18n.t.game.pauseManual,
  );

  let confirmQuit = $state(false);
  /** True after "Stay": focus goes back to the button that opened the question. */
  let stayed = $state(false);

  function stay() {
    stayed = true;
    confirmQuit = false;
  }
</script>

<Modal
  title={i18n.t.game.pausedTitle}
  onCancel={() => (confirmQuit ? stay() : onResume())}
  describedBy="pause-reason"
  onkeydown={(event) => {
    if (event.code === 'KeyP' && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      onResume();
    }
  }}
>
  <!-- The question replaces the first set of buttons, so the dialog never outgrows a short screen. -->
  {#if confirmQuit}
    <div role="group" aria-label={i18n.t.game.confirmLeaveGroup}>
      <p id="pause-reason" class={styles.text}>{i18n.t.game.confirmLeaveText}</p>
      <div class={styles.actions}>
        <Button onclick={stay} autofocus>{i18n.t.game.stay}</Button>
        <Button variant="secondary" onclick={onQuit}>{i18n.t.game.leave}</Button>
      </div>
    </div>
  {:else}
    <p id="pause-reason" class={styles.text}>{reasonText}</p>
    <div class={styles.actions}>
      <Button class={styles.wide} onclick={onResume} autofocus={!stayed}>{i18n.t.game.resume}</Button>
      <Button variant="secondary" onclick={onRestart}>{i18n.t.game.restart}</Button>
      <Button variant="secondary" onclick={() => (confirmQuit = true)} autofocus={stayed}>{i18n.t.game.mainMenu}</Button>
    </div>
  {/if}
</Modal>

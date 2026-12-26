<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import type { HudState, PauseReason } from '../../game/GameSession';
  import Button from '../../ui/Button.svelte';
  import Modal from '../../ui/Modal.svelte';
  import OrderList from './OrderList.svelte';
  import UpgradeList from './UpgradeList.svelte';
  import styles from './PauseDialog.module.css';

  let {
    reason,
    orders,
    upgrades,
    maxLevel,
    onResume,
    onRestart,
    onQuit,
    onRetire,
  }: {
    /** A voyage: the captain may end it here and keep the score. */
    onRetire?: () => void;
    reason: PauseReason | null;
    orders: HudState['orders'];
    upgrades: HudState['upgrades'];
    maxLevel: number;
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
          : reason === 'gamepad'
            ? i18n.t.game.pauseGamepad
            : i18n.t.game.pauseManual,
  );

  let confirmQuit = $state(false);
  let confirmRetire = $state(false);
  /** True after "Stay": focus goes back to the button that opened the question. */
  let stayed = $state(false);

  function stay() {
    stayed = true;
    confirmQuit = false;
    confirmRetire = false;
  }
</script>

<Modal
  title={i18n.t.game.pausedTitle}
  onCancel={() => (confirmQuit || confirmRetire ? stay() : onResume())}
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
  {#if confirmRetire}
    <div role="group" aria-label={i18n.t.voyage.retire}>
      <p id="pause-reason" class={styles.text}>{i18n.t.voyage.confirmRetire}</p>
      <div class={styles.actions}>
        <Button onclick={stay} autofocus text={i18n.t.game.stay} />
        <Button variant="secondary" onclick={onRetire} text={i18n.t.voyage.retireYes} />
      </div>
    </div>
  {:else if confirmQuit}
    <div role="group" aria-label={i18n.t.game.confirmLeaveGroup}>
      <p id="pause-reason" class={styles.text}>{i18n.t.game.confirmLeaveText}</p>
      <div class={styles.actions}>
        <Button onclick={stay} autofocus text={i18n.t.game.stay} />
        <Button variant="secondary" onclick={onQuit} text={i18n.t.game.leave} />
      </div>
    </div>
  {:else}
    <p id="pause-reason" class={styles.text}>{reasonText}</p>
    <div class={styles.actions}>
      <Button class={styles.wide} onclick={onResume} autofocus={!stayed} text={i18n.t.game.resume} />
      {#if onRetire}<Button variant="secondary" class={styles.wide} onclick={() => (confirmRetire = true)} text={i18n.t.voyage.retire} />{/if}
      <Button variant="secondary" onclick={onRestart} text={i18n.t.game.restart} />
      <Button variant="secondary" onclick={() => (confirmQuit = true)} autofocus={stayed} text={i18n.t.game.mainMenu} />
    </div>
    {#if orders.length}
      <section class={styles.sheet}>
        <h3>{i18n.t.game.orders}</h3>
        <OrderList {orders} />
      </section>
    {/if}
    {#if upgrades.length}
      <section class={styles.sheet}>
        <h3>{i18n.t.game.upgrades}</h3>
        <UpgradeList {upgrades} max={maxLevel} />
      </section>
    {/if}
  {/if}
</Modal>

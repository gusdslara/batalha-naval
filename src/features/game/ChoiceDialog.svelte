<script lang="ts">
  import { i18n, fmt } from '../../i18n/index.svelte';
  import type { HudState } from '../../game/GameSession';
  import { icons } from '../../ui/icons.svelte';
  import Letters from '../../ui/Letters.svelte';
  import Modal from '../../ui/Modal.svelte';
  import { molded } from '../../ui/clay/mold';
  import { CARD_ART } from './cardArt';
  import styles from './ChoiceDialog.module.css';

  let {
    choice,
    onPick,
    onPause,
  }: { choice: NonNullable<HudState['choice']>; onPick: (index: number) => void; onPause: () => void } = $props();

  /** The cards are still falling: whoever is hammering the cannons must not take one by accident. */
  const FALL_MS = 400;
  /** Space and the A button also fire the bow cannon, so on a focused card they wait a little longer. */
  const HAMMER_MS = 900;
  const opened = performance.now();
  const STEPS: Readonly<Record<string, 1 | -1>> = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1 };

  let listEl = $state<HTMLUListElement | null>(null);
  let picked = $state<number | null>(null);

  function pick(index: number, wait = FALL_MS) {
    if (picked !== null || index >= choice.cards.length || performance.now() - opened < wait) return;
    picked = index;
    onPick(index);
  }

  function onkeydown(event: KeyboardEvent) {
    // Keys of the helm stay held under the dialog: the ship goes on as it was when the cards leave.
    event.stopPropagation();
    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) onPause();
      return;
    }
    if (event.repeat) {
      if (event.code !== 'Tab') event.preventDefault();
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-3])$/.exec(event.code)?.[1];
    if (digit) {
      event.preventDefault();
      pick(Number(digit) - 1);
      return;
    }
    const step = STEPS[event.code];
    if (!step) return;
    event.preventDefault();
    const cards = [...(listEl?.querySelectorAll('button') ?? [])];
    const at = cards.indexOf(document.activeElement as HTMLButtonElement);
    cards[(at + step + cards.length) % cards.length]?.focus();
  }
</script>

<Modal title={choice.reason === 'chest' ? i18n.t.game.chestCard : i18n.t.game.chooseCard} class={styles.dialog} {onkeydown}>
  <ul class={styles.cards} bind:this={listEl} data-testid="choice">
    {#each choice.cards as card, i (card.id)}
      <li style={`--i: ${i}`}>
        <button
          type="button"
          class={`clay ${styles.card}`}
          data-card={card.id}
          data-picked={picked === i || undefined}
          onclick={(event) => pick(i, event.detail === 0 ? HAMMER_MS : FALL_MS)}
          {@attach molded('cream')}
        >
          <span class={`clay-disc ${styles.picture}`}><img src={icons[CARD_ART[card.id]]} alt="" width="44" height="44" draggable="false" /></span>
          <span class={styles.words}>
            <strong><Letters text={i18n.t.game.cards[card.id].name} dye="ink" stamped /></strong>
            <span>{i18n.t.game.cards[card.id].text}</span>
          </span>
          {#if card.level !== null}
            <span class={styles.pips}>
              <span class="visually-hidden">{fmt(i18n.t.game.cardLevel, { n: card.level, max: card.max })}</span>
              {#each Array.from({ length: card.max }, (_, n) => n < (card.level ?? 0)) as on, n (n)}<i data-on={on || undefined} aria-hidden="true"></i>{/each}
            </span>
          {/if}
          <kbd class={styles.key} aria-hidden="true">{i + 1}</kbd>
        </button>
      </li>
    {/each}
  </ul>
</Modal>

<script lang="ts">
  import { i18n, fmt } from '../../i18n/index.svelte';
  import type { ChoiceId } from '../../game/config/gameplay';
  import { icons } from '../../ui/icons.svelte';
  import { CARD_ART } from './cardArt';
  import styles from './UpgradeList.module.css';

  let { upgrades, max }: { upgrades: ReadonlyArray<{ id: ChoiceId; level: number }>; max: number } = $props();
</script>

<ul class={styles.list} aria-label={i18n.t.game.upgrades}>
  {#each upgrades as { id, level } (id)}
    <li class={`clay-disc ${styles.item}`} title={i18n.t.game.cards[id].name}>
      <img src={icons[CARD_ART[id]]} alt="" width="26" height="26" />
      <span class="visually-hidden">{i18n.t.game.cards[id].name}: {fmt(i18n.t.game.cardLevel, { n: level, max })}</span>
      <b aria-hidden="true">{level}</b>
    </li>
  {/each}
</ul>

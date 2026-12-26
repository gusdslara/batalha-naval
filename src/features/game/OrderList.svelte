<script lang="ts">
  import { i18n, fmt } from '../../i18n/index.svelte';
  import type { OrderState } from '../../game/GameSession';
  import { icons } from '../../ui/icons.svelte';
  import styles from './OrderList.module.css';

  /** The orders of the day: three things to do besides staying afloat. */
  let { orders }: { orders: readonly OrderState[] } = $props();
</script>

<ul class={styles.list} aria-label={i18n.t.game.orders}>
  {#each orders as order (order.id)}
    <li data-done={order.done || undefined}>
      <span class={styles.mark} aria-hidden="true">{#if order.done}<img src={icons.iconCheck} alt="" width="16" height="16" />{/if}</span>
      <span>{order.id === 'chest' && order.target === 1 ? i18n.t.game.chestOne : fmt(i18n.t.game.objectives[order.id], { n: order.target })}</span>
      {#if order.done}
        <span class="visually-hidden">{i18n.t.game.ready}</span>
      {:else if order.target > 1}
        <span class={styles.count}>{order.progress}/{order.target}</span>
      {/if}
    </li>
  {/each}
</ul>

<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import type { HudState } from '../../game/GameSession';
  import { icons } from '../../ui/icons.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import styles from './Hud.module.css';

  const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  let { hud, onPause }: { hud: HudState; onPause: () => void } = $props();

  const ratio = $derived(Math.max(0, hud.hp / hud.maxHp));
  const tone = $derived(ratio > 0.5 ? 'good' : ratio > 0.25 ? 'warn' : 'bad');
</script>

{#snippet weaponBadge(icon: string, label: string, ready: boolean, serial: number, duration: number)}
  <li
    class={`clay-disc ${styles.weapon}`}
    data-ready={ready}
    aria-label={`${label}: ${ready ? i18n.t.game.ready : i18n.t.game.reloading}`}
  >
    <img src={icon} alt="" width="26" height="26" />
    {#if !ready}
      {#key serial}
        <span class="reload-ring" data-paused={hud.phase !== 'running' || undefined} style={`--reload: ${duration}s`}></span>
      {/key}
    {/if}
  </li>
{/snippet}

<header class={styles.hud} aria-label={i18n.t.game.matchStatus}>
  <div class={styles.bar}>
    <div class={`clay ${styles.health}`} data-tone={tone} data-covered={hud.covered.hudLeft || undefined} {@attach molded('navy', 'plate')}>
      <img src={icons.iconHeart} alt="" width="26" height="26" />
      <div
        class={styles.healthBar}
        role="meter"
        aria-label={i18n.t.game.health}
        aria-valuemin={0}
        aria-valuemax={hud.maxHp}
        aria-valuenow={hud.hp}
      >
        {#if ratio > 0}<span class={styles.fill} style={`--hp: ${ratio}`}></span>{/if}
        <b data-testid="hud-health"><Letters text={`${hud.hp}/${hud.maxHp}`} backed tabular /></b>
      </div>
    </div>

    <div class={styles.right} data-covered={hud.covered.hudRight || undefined}>
      <div class={`clay ${styles.counter}`} {@attach molded('navy', 'plate')}>
        <img src={icons.iconScore} alt="" width="26" height="26" />
        <span class="visually-hidden">{i18n.t.game.score}</span>
        {#key hud.score}
          <span class={`${styles.value} ${styles.score} ${styles.bump}`} data-testid="hud-score"><Letters text={String(hud.score)} tabular /></span>
        {/key}
      </div>
      <div class={`clay ${styles.counter}`} data-warning={hud.remainingSec <= 10 || undefined} {@attach molded(hud.remainingSec <= 10 ? 'alarm' : 'navy', 'plate')}>
        <img src={icons.iconTime} alt="" width="26" height="26" />
        <span class="visually-hidden">{i18n.t.game.timeLeft}</span>
        <span class={`${styles.value} ${styles.time}`} data-testid="hud-time">
          <time datetime={`PT${hud.remainingSec}S`}><Letters text={formatClock(hud.remainingSec)} tabular /></time>
        </span>
      </div>
      <button
        type="button"
        class={`clay-disc ${styles.pause}`}
        onclick={onPause}
        aria-label={i18n.t.game.pauseGame}
        disabled={hud.phase !== 'running'}
      >
        <img src={icons.iconPause} alt="" width="26" height="26" />
      </button>
    </div>
  </div>

  <ul class={styles.weapons} aria-label={i18n.t.game.cannons} data-covered={hud.covered.weapons || undefined}>
    {@render weaponBadge(icons.iconFireLeft, i18n.t.game.weaponLeft, hud.weaponsReady.left, hud.fireSerial.left, hud.cooldownSec.left)}
    {@render weaponBadge(icons.iconFireFront, i18n.t.game.weaponFront, hud.weaponsReady.front, hud.fireSerial.front, hud.cooldownSec.front)}
    {@render weaponBadge(icons.iconFireRight, i18n.t.game.weaponRight, hud.weaponsReady.right, hud.fireSerial.right, hud.cooldownSec.right)}
  </ul>
</header>

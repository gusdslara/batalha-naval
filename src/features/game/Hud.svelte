<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import type { HudState } from '../../game/GameSession';
  import { icons } from '../../ui/icons.svelte';
  import Letters from '../../ui/Letters.svelte';
  import type { Dye } from '../../ui/clay/dye';
  import { molded } from '../../ui/clay/mold';
  import OrderList from './OrderList.svelte';
  import styles from './Hud.module.css';

  const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  let { hud, onPause }: { hud: HudState; onPause: () => void } = $props();

  const ratio = $derived(Math.max(0, hud.hp / hud.maxHp));
  const tone = $derived(ratio > 0.5 ? 'good' : ratio > 0.25 ? 'warn' : 'bad');
  /** Nothing moves: the rings wait too. */
  const still = $derived(hud.phase !== 'running' || hud.choice !== null);

  /** The orders of the day hang under the hull plate for the first seconds; later they are in the pause. */
  const ORDERS_SEC = 7;
  const startSec = untrack(() => hud.remainingSec);
  const voyage = $derived(hud.mode === 'adventure');
  const reading = $derived(hud.phase === 'running' && (voyage ? hud.elapsedSec : startSec - hud.remainingSec) < ORDERS_SEC);
  const lastSeconds = $derived(!voyage && hud.remainingSec <= 10);
  /** The guns of the ship answer only to whoever holds the wheel. */
  const atHelm = $derived(!hud.crew || hud.crew.state === 'helm');

  const powers = $derived([
    { id: 'rapid', icon: icons.fxRapid, name: i18n.t.game.crates.rapid, left: hud.effects.rapid },
    { id: 'shield', icon: icons.fxShield, name: i18n.t.game.crates.shield, left: hud.effects.shield },
    { id: 'magnet', icon: icons.cardMagnet, name: i18n.t.game.crates.magnet, left: hud.effects.magnet },
  ].filter((p) => p.left > 0));

  const comboDye = $derived<Dye>(hud.combo.multiplier >= 4 ? 'red' : hud.combo.multiplier === 3 ? 'brass' : 'wood');
  const BANNER_DYE = { alarm: 'alarm', good: 'brass', plain: 'deep' } as const;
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
        <span class="reload-ring" data-paused={still || undefined} style={`--reload: ${duration}s`}></span>
      {/key}
    {/if}
  </li>
{/snippet}

<header class={styles.hud} aria-label={i18n.t.game.matchStatus}>
  <div class={styles.bar}>
    <div class={styles.left} data-covered={hud.covered.hudLeft || undefined}>
    <div class={`clay ${styles.health}`} data-tone={tone} {@attach molded('navy', 'plate')}>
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
    <div class={styles.under}>
      <div class={styles.progress}>
        {#key hud.level}
          <span class={`clay-disc ${styles.level}`} data-testid="hud-level">
            <span class="visually-hidden">{fmt(i18n.t.game.level, { n: hud.level })}</span>
            <Letters text={String(hud.level)} dye="ink" stamped tabular />
          </span>
        {/key}
        <div class={styles.coins} role="meter" aria-label={i18n.t.game.coins} aria-valuemin={0} aria-valuemax={hud.toNext} aria-valuenow={hud.xp}>
          {#if hud.xp > 0}<span class={styles.fill} style={`--hp: ${Math.min(1, hud.xp / hud.toNext)}`}></span>{/if}
        </div>
      </div>
      {#if powers.length}
        <ul class={styles.powers}>
          {#each powers as { id, icon, name, left } (id)}
            <li class={`clay-disc ${styles.power}`} data-ending={left <= 2 || undefined} aria-label={name}>
              <img src={icon} alt="" width="24" height="24" />
              <b aria-hidden="true">{left}</b>
            </li>
          {/each}
        </ul>
      {/if}
      {#if reading && hud.orders.length}
        <div class={`clay slap ${styles.orders}`} {@attach molded('deep', 'plate')}>
          <h2>{i18n.t.game.orders}</h2>
          <OrderList orders={hud.orders} />
        </div>
      {/if}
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
      <div class={`clay ${styles.counter}`} data-warning={lastSeconds || undefined} {@attach molded(lastSeconds ? 'alarm' : 'navy', 'plate')}>
        <img src={icons.iconTime} alt="" width="26" height="26" />
        <span class="visually-hidden">{voyage ? i18n.t.voyage.elapsed : i18n.t.game.timeLeft}</span>
        <span class={`${styles.value} ${styles.time}`} data-testid="hud-time">
          <time datetime={`PT${voyage ? hud.elapsedSec : hud.remainingSec}S`}><Letters text={formatClock(voyage ? hud.elapsedSec : hud.remainingSec)} tabular /></time>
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
      {#if hud.combo.multiplier > 1}
        {#key hud.combo.multiplier}
          <div class={`clay ${styles.combo}`} data-testid="hud-combo" data-ink={comboDye === 'brass' || undefined} aria-label={fmt(i18n.t.game.combo, { n: hud.combo.multiplier })} role="img" {@attach molded(comboDye, 'plate')}>
            <Letters text={`×${hud.combo.multiplier}`} dye={comboDye === 'brass' ? 'ink' : 'cream'} stamped={comboDye === 'brass'} />
            {#key hud.combo.count}
              <span class={styles.fuse} data-paused={still || undefined} style={`--fuse: ${hud.combo.sec}s`}></span>
            {/key}
          </div>
        {/key}
      {/if}
    </div>
  </div>

  {#if atHelm}
  <ul class={styles.weapons} aria-label={i18n.t.game.cannons} data-covered={hud.covered.weapons || undefined}>
    {@render weaponBadge(icons.iconFireLeft, i18n.t.game.weaponLeft, hud.weaponsReady.left, hud.fireSerial.left, hud.cooldownSec.left)}
    {@render weaponBadge(icons.iconFireFront, i18n.t.game.weaponFront, hud.weaponsReady.front, hud.fireSerial.front, hud.cooldownSec.front)}
    {@render weaponBadge(icons.iconFireRight, i18n.t.game.weaponRight, hud.weaponsReady.right, hud.fireSerial.right, hud.cooldownSec.right)}
    {@render weaponBadge(icons.iconDash, i18n.t.game.weaponDash, hud.weaponsReady.dash, hud.fireSerial.dash, hud.cooldownSec.dash)}
  </ul>
  {/if}

  {#if hud.banner && hud.phase === 'running'}
    {#key hud.banner.serial}
      <div class={styles.banner} aria-hidden="true" data-testid="hud-banner">
        <span class="clay" data-tone={hud.banner.tone} {@attach molded(BANNER_DYE[hud.banner.tone], 'plate')}><Letters text={hud.banner.text} dye={hud.banner.tone === 'good' ? 'ink' : 'cream'} stamped={hud.banner.tone === 'good'} /></span>
      </div>
    {/key}
  {/if}
</header>

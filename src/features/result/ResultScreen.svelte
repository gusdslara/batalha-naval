<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { DEFAULT_GAMEPLAY, ENEMY_KINDS, UPGRADE_IDS } from '../../game/config/gameplay';
  import Button from '../../ui/Button.svelte';
  import RecordStatus from '../records/RecordStatus.svelte';
  import UpgradeList from '../game/UpgradeList.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import { focusHeading } from '../../ui/focusHeading';
  import { formatDuration } from '../../ui/format';
  import styles from './ResultScreen.module.css';

  const record = $derived(appState.lastResult?.record ?? null);
  /** The first match may bring half a dozen feats; all of them are in the log. */
  const NEWS_SHOWN = 3;
  const won = $derived(record?.endReason === 'time_up');
  const facts = $derived(appState.lastResult?.facts ?? null);
  const sunk = $derived(facts ? ENEMY_KINDS.reduce((sum, kind) => sum + facts.kills[kind], 0) : 0);
  /** Each upgrade once, with the level it reached. */
  const upgrades = $derived(facts ? UPGRADE_IDS.map((id) => ({ id, level: facts.cards.filter((card) => card === id).length })).filter((u) => u.level > 0) : []);
  const news = $derived.by(() => {
    const what = appState.lastResult?.news;
    if (!what) return [];
    const { result } = i18n.t;
    return [
      ...(what.newBest && (record?.score ?? 0) > 0 ? [result.newBest] : []),
      ...(what.rankUp ? [fmt(result.rankUp, { rank: result.ranks[what.rankUp] })] : []),
      ...what.newFeats.map((id) => fmt(result.feat, { feat: result.feats[id] })),
    ];
  });
</script>

{#if !record}
  <section class={`clay slap ${styles.panel}`} {@attach molded('navy', 'panel')}>
    <h1 class={styles.reason} {@attach focusHeading}>{i18n.t.result.noMatch}</h1>
    <Button onclick={() => appState.navigate('menu')} text={i18n.t.result.mainMenu} />
  </section>
{:else}
  <section class={`clay slap ${styles.panel}`} aria-labelledby="result-title" {@attach molded('navy', 'panel')}>
    <h1 id="result-title" class={styles.title} {@attach focusHeading}><Letters text={won ? i18n.t.result.timeUpTitle : i18n.t.result.sunkTitle} dye="brass" /></h1>
    <p class={styles.reason}>{won ? i18n.t.result.timeUpReason : i18n.t.result.sunkReason}</p>
    <dl class={styles.stats}>
      <div>
        <dt>{i18n.t.result.score}</dt>
        <dd data-testid="result-score">{record.score}</dd>
      </div>
      <div>
        <dt>{i18n.t.result.timePlayed}</dt>
        <dd data-testid="result-duration">{formatDuration(record.durationMs)}</dd>
      </div>
      <div class={styles.ending}>
        <dt>{i18n.t.result.endedBy}</dt>
        <dd data-testid="result-reason">{won ? i18n.t.result.timeUp : i18n.t.result.destroyed}</dd>
      </div>
    </dl>
    {#if facts}
      <div class={styles.story}>
        <dl class={styles.facts}>
          <div><dt>{i18n.t.result.sunk}</dt><dd>{sunk}</dd></div>
          <div><dt>{i18n.t.result.bestCombo}</dt><dd>×{facts.bestMultiplier}</dd></div>
          <div><dt>{i18n.t.result.orders}</dt><dd>{facts.objectives}/{facts.objectivesGiven}</dd></div>
        </dl>
        {#if news.length}
          <ul class={styles.news} data-testid="result-news">
            {#each news.slice(0, NEWS_SHOWN) as text (text)}<li>{text}</li>{/each}
          </ul>
        {/if}
        {#if upgrades.length}<UpgradeList {upgrades} max={DEFAULT_GAMEPLAY.upgrades.maxLevel} />{/if}
      </div>
    {/if}
    <p class={styles.setup}>
      {fmt(i18n.t.result.setup, {
        session: record.config.sessionTimeSec,
        spawn: record.config.spawnIntervalSec,
      })}
    </p>
    <RecordStatus matchId={record.matchId} />
    <div class={styles.actions}>
      <Button onclick={appState.startMatch} autofocus text={i18n.t.result.playAgain} />
      <Button variant="secondary" data-back onclick={() => appState.navigate('menu')} text={i18n.t.result.mainMenu} />
    </div>
  </section>
{/if}

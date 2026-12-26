<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import Button from '../../ui/Button.svelte';
  import RecordStatus from '../records/RecordStatus.svelte';
  import { focusHeading } from '../../ui/focusHeading';
  import { formatDuration } from '../../ui/format';
  import styles from './ResultScreen.module.css';

  const record = $derived(appState.lastResult?.record ?? null);
  const won = $derived(record?.endReason === 'time_up');
</script>

{#if !record}
  <section class={`clay ${styles.panel}`}>
    <h1 class={styles.reason} {@attach focusHeading}>{i18n.t.result.noMatch}</h1>
    <Button onclick={() => appState.navigate('menu')}>{i18n.t.result.mainMenu}</Button>
  </section>
{:else}
  <section class={`clay ${styles.panel}`} aria-labelledby="result-title">
    <h1 id="result-title" class={styles.title} {@attach focusHeading}>{won ? i18n.t.result.timeUpTitle : i18n.t.result.sunkTitle}</h1>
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
    <p class={styles.setup}>
      {fmt(i18n.t.result.setup, {
        session: record.config.sessionTimeSec,
        spawn: record.config.spawnIntervalSec,
      })}
    </p>
    <RecordStatus matchId={record.matchId} />
    <div class={styles.actions}>
      <Button onclick={appState.startMatch} autofocus>{i18n.t.result.playAgain}</Button>
      <Button variant="secondary" onclick={() => appState.navigate('menu')}>{i18n.t.result.mainMenu}</Button>
    </div>
  </section>
{/if}

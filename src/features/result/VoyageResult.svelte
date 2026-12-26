<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n } from '../../i18n/index.svelte';
  import Button from '../../ui/Button.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import { focusHeading } from '../../ui/focusHeading';
  import { formatDuration } from '../../ui/format';
  import styles from './ResultScreen.module.css';

  const last = $derived(appState.voyages.last);
  const retired = $derived(last?.endReason === 'retired');
</script>

{#if !last}
  <section class={`clay slap ${styles.panel}`} {@attach molded('navy', 'panel')}>
    <h1 class={styles.reason} {@attach focusHeading}>{i18n.t.result.noMatch}</h1>
    <Button onclick={() => appState.navigate('menu')} text={i18n.t.result.mainMenu} />
  </section>
{:else}
  <section class={`clay slap ${styles.panel}`} aria-labelledby="voyage-title" data-testid="voyage-result" {@attach molded('navy', 'panel')}>
    <h1 id="voyage-title" class={styles.title} {@attach focusHeading}><Letters text={retired ? i18n.t.voyage.resultRetired : i18n.t.voyage.resultSunk} dye="brass" /></h1>
    <p class={styles.reason}>{retired ? i18n.t.voyage.reasonRetired : last.flooded ? i18n.t.voyage.reasonFlooded : i18n.t.voyage.reasonSunk}</p>
    <dl class={styles.stats}>
      <div>
        <dt>{i18n.t.result.score}</dt>
        <dd data-testid="voyage-score">{last.score}</dd>
      </div>
      <div>
        <dt>{i18n.t.voyage.elapsed}</dt>
        <dd data-testid="voyage-duration">{formatDuration(last.durationMs)}</dd>
      </div>
      <div class={styles.ending}>
        <dt>{i18n.t.result.sunk}</dt>
        <dd data-testid="voyage-sunk">{last.sunk}</dd>
      </div>
    </dl>
    <div class={styles.story}>
      <dl class={styles.facts}>
        <div><dt>{i18n.t.voyage.best}</dt><dd data-testid="voyage-best">{appState.voyages.best}</dd></div>
        <div><dt>{i18n.t.voyage.voyages}</dt><dd>{appState.voyages.count}</dd></div>
      </dl>
      {#if appState.voyageBest}
        <ul class={styles.news} data-testid="result-news"><li>{i18n.t.result.newBest}</li></ul>
      {/if}
    </div>
    <div class={styles.actions}>
      <Button onclick={appState.startAdventure} autofocus text={i18n.t.voyage.sailAgain} />
      <Button variant="secondary" data-back onclick={() => appState.navigate('menu')} text={i18n.t.result.mainMenu} />
    </div>
  </section>
{/if}

<script lang="ts">
  import { useQueryClient } from '@tanstack/svelte-query';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { resetDb } from '../../mocks/db';
  import { reseedLatency } from '../../mocks/handlers';
  import { DEFAULT_LAB, readLabState, SCENARIOS, writeLabState, type ScenarioId } from '../../mocks/scenarios';
  import { outbox } from '../records/outbox';
  import Button from '../../ui/Button.svelte';
  import Modal from '../../ui/Modal.svelte';
  import styles from './NetworkLab.module.css';

  let { onClose }: { onClose: () => void } = $props();

  const client = useQueryClient();
  let labState = $state(readLabState());
  let notice = $state('');

  const scenarioIds = Object.keys(SCENARIOS) as ScenarioId[];

  function apply(scenario: ScenarioId, seed = labState.seed) {
    const next = { scenario, seed };
    writeLabState(next);
    reseedLatency(seed);
    labState = next;
    notice = fmt(i18n.t.lab.noticeScenario, { label: i18n.t.lab.scenarios[scenario] });
    void client.resetQueries({ queryKey: ['ranking'] });
    void client.resetQueries({ queryKey: ['history'] });
  }

  function resetAll() {
    resetDb();
    writeLabState(DEFAULT_LAB);
    reseedLatency(DEFAULT_LAB.seed);
    labState = DEFAULT_LAB;
    notice = i18n.t.lab.noticeReset;
    void client.resetQueries();
  }
</script>

{#snippet footer()}
  <Button onclick={onClose}>{i18n.t.lab.close}</Button>
{/snippet}

<Modal title={i18n.t.lab.title} onCancel={onClose} class={styles.lab} {footer}>
  <p class={styles.intro}>{i18n.t.lab.intro}</p>
  <fieldset class={styles.scenarios}>
    <legend>{i18n.t.lab.scenario}</legend>
    {#each scenarioIds as id (id)}
      <label class={styles.option}>
        <input
          class="clay-check"
          type="radio"
          name="scenario"
          value={id}
          checked={labState.scenario === id}
          onchange={() => apply(id)}
        />
        <span>{i18n.t.lab.scenarios[id]}</span>
      </label>
    {/each}
  </fieldset>
  <label class={styles.seed}>
    {i18n.t.lab.latencySeed}
    <input
      class="clay-field"
      type="number"
      inputmode="numeric"
      min={0}
      value={labState.seed}
      onchange={(event) => {
        const seed = Math.max(0, Math.floor(Number(event.currentTarget.value) || 0));
        event.currentTarget.value = String(seed);
        apply(labState.scenario, seed);
      }}
    />
  </label>
  <p role="status" class={styles.notice}>{notice}</p>
  <div class={styles.actions}>
    <Button variant="secondary" onclick={resetAll}>{i18n.t.lab.resetServer}</Button>
    <Button
      variant="secondary"
      onclick={() => {
        outbox.clear();
        notice = i18n.t.lab.noticeCleared;
      }}
    >
      {i18n.t.lab.clearPending}
    </Button>
  </div>
</Modal>

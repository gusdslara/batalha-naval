import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { resetDb } from '../../mocks/db';
import { reseedLatency } from '../../mocks/handlers';
import { DEFAULT_LAB, readLabState, SCENARIOS, writeLabState, type ScenarioId } from '../../mocks/scenarios';
import { outbox } from '../records/outbox';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';
import styles from './NetworkLab.module.css';

/**
 * Picks the MSW scenario for the ranking/history APIs. Choices persist in localStorage (and can be
 * forced with ?scenario=<id>) so failures reproduce across refreshes, in dev and in the deploy.
 */
export function NetworkLab({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const [state, setState] = useState(readLabState);
  const [notice, setNotice] = useState('');
  const groupId = useId();

  const apply = (scenario: ScenarioId, seed = state.seed) => {
    const next = { scenario, seed };
    writeLabState(next);
    reseedLatency(seed);
    setState(next);
    setNotice(`Scenario set to “${SCENARIOS[scenario]}”.`);
    void client.resetQueries({ queryKey: ['ranking'] });
    void client.resetQueries({ queryKey: ['history'] });
  };

  const resetAll = () => {
    resetDb();
    writeLabState(DEFAULT_LAB);
    reseedLatency(DEFAULT_LAB.seed);
    setState(DEFAULT_LAB);
    setNotice('Mock server restored: fixtures reloaded and scenario set to Success.');
    void client.resetQueries();
  };

  return (
    <Modal title="Network Lab" onCancel={onClose} className={styles.lab}>
      <p className={styles.intro}>Simulate network conditions for the Ranking and Match History APIs. The game itself never needs the network.</p>
      <fieldset className={styles.scenarios}>
        <legend id={groupId}>Scenario</legend>
        {(Object.entries(SCENARIOS) as Array<[ScenarioId, string]>).map(([id, label]) => (
          <label key={id} className={styles.option}>
            <input type="radio" name="scenario" value={id} checked={state.scenario === id} onChange={() => apply(id)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <label className={styles.seed}>
        Latency seed
        <input
          type="number"
          min={0}
          value={state.seed}
          onChange={(e) => {
            const seed = Math.max(0, Math.floor(Number(e.target.value) || 0));
            apply(state.scenario, seed);
          }}
        />
      </label>
      <p role="status" className={styles.notice}>{notice}</p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={resetAll}>Reset mock server</Button>
        <Button
          variant="secondary"
          onClick={() => {
            outbox.clear();
            setNotice('Pending match records cleared.');
          }}
        >
          Clear pending records
        </Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    </Modal>
  );
}

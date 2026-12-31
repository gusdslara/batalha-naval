<script lang="ts">
  import { seaArrived } from '../../app/splash';
  import styles from './MenuBackdrop.module.css';

  let sceneEl = $state<HTMLDivElement | null>(null);

  $effect(() => {
    const host = sceneEl;
    if (!host) return;
    let gone = false;
    let teardown = () => {};
    // The menu works without a GPU: plain blue clay stays behind it, and the match reports the problem.
    const failed = (error: unknown) => {
      console.warn('The menu backdrop could not start.', error);
      seaArrived();
    };
    import('./menuScene').then(({ mountMenuSea }) => {
      if (!gone) teardown = mountMenuSea(host, seaArrived, failed);
    }).catch(failed);
    return () => {
      gone = true;
      teardown();
    };
  });
</script>

<div class={styles.backdrop}>
  <div bind:this={sceneEl} class={styles.scene}></div>
</div>

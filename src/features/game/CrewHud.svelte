<script lang="ts" module>
  /** How often each lesson has been shown since the page loaded: twice is enough. */
  const shown: Record<string, number> = {};
  const LESSONS = 2;
  const LESSON_MS = 9000;
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import type { GameSession, HudState } from '../../game/GameSession';
  import { device as machine, inputMode } from '../../game/input/inputDevice';
  import { icons } from '../../ui/icons.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import styles from './CrewHud.module.css';

  let { session, hud }: { session: GameSession; hud: HudState } = $props();

  let device = $state(inputMode.getSnapshot().mode);
  $effect(() => inputMode.subscribe(() => (device = inputMode.getSnapshot().mode)));

  const crew = $derived(hud.crew!);
  const playing = $derived(hud.phase === 'running' && hud.choice === null);
  /** What the lesson is about: walking, flying and climbing are one thing to learn. */
  const topic = $derived(crew.carry ? 'bucket' : crew.holes > 0 ? 'leak' : crew.state === 'helm' ? 'helm' : crew.state === 'gun' ? 'gun' : crew.state === 'swim' ? 'swim' : 'foot');
  const wet = $derived(crew.holes > 0 || crew.water > 0);
  const waterTone = $derived(crew.water >= 60 ? 'bad' : crew.water >= 30 || crew.holes > 0 ? 'warn' : 'good');

  const useText = $derived.by(() => {
    const { use } = i18n.t.voyage;
    switch (crew.use) {
      case 'leave':
        return crew.state === 'gun' ? use.leaveGun : use.leaveWheel;
      case 'wheel':
        return use.wheel;
      case 'gun':
        return use.gun;
      case 'ladder':
        return use.ladder;
      case 'patch':
        return use.patch;
      case 'scoop':
        return use.scoop;
      case 'throw':
        return use.throw;
      default:
        return null;
    }
  });
  const key = $derived(device === 'gamepad' ? 'X' : 'F');
  /** A phone has no F key: whenever its buttons are on the glass, the plate shows what a finger does. */
  const fingers = $derived(device === 'touch' || (device === 'mouse' && machine.fingerFirst));

  let lesson = $state<string | null>(null);
  $effect(() => {
    const what = topic;
    const pad = device === 'gamepad';
    const touch = fingers;
    return untrack(() => {
      const name = what === 'leak' || what === 'bucket' ? what : `${what}:${touch ? 'touch' : pad ? 'pad' : 'keys'}`;
      if (touch && what !== 'foot' && what !== 'swim' && what !== 'leak' && what !== 'bucket') return void (lesson = null);
      if ((shown[name] ?? 0) >= LESSONS) return void (lesson = null);
      shown[name] = (shown[name] ?? 0) + 1;
      const { tips, guide, leakTip, bucketTip } = i18n.t.voyage;
      lesson = what === 'leak' ? leakTip : what === 'bucket' ? bucketTip : touch ? (what === 'swim' ? tips.swimKeys : guide.touch) : tips[`${what}${pad ? 'Pad' : 'Keys'}`];
      const timer = setTimeout(() => (lesson = null), LESSON_MS);
      return () => clearTimeout(timer);
    });
  });

  function press(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    event.preventDefault();
    session.setCrewControl('use', true);
  }
  const release = () => session.setCrewControl('use', false);
  /** Screen readers and switch access activate buttons with a click that no pointer made (detail 0). */
  function assist(event: MouseEvent) {
    if (event.detail !== 0) return;
    session.setCrewControl('use', true);
    setTimeout(release, 60);
  }
</script>

{#if playing}
  <div class={styles.crew} data-state={crew.state} data-testid="crew-hud">
    {#if wet}
      <div
        class={`clay ${styles.water}`}
        data-testid="crew-water"
        data-tone={waterTone}
        role="meter"
        aria-label={i18n.t.voyage.water}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={crew.water}
        aria-valuetext={`${fmt(i18n.t.voyage.waterLevel, { pct: crew.water })}. ${fmt(i18n.t.voyage.holesOpen, { n: crew.holes })}`}
        {@attach molded('deep', 'plate')}
      >
        <img src={icons.iconWater} alt="" width="20" height="20" draggable="false" />
        <span class={styles.gauge}><span class={styles.level} style:width={`${crew.water}%`}></span></span>
        <span class={styles.pct} data-testid="crew-water-pct">{crew.water}%</span>
        {#if crew.holes > 0}
          <span class={styles.holes} data-testid="crew-holes" title={fmt(i18n.t.voyage.holesOpen, { n: crew.holes })}>
            <img src={icons.iconHammer} alt="" width="18" height="18" draggable="false" />{crew.holes}
          </span>
        {/if}
      </div>
    {/if}
    {#if lesson}
      <p class={`clay ${styles.lesson}`} data-testid="crew-lesson" {@attach molded('deep', 'plate')}>{lesson}</p>
    {/if}
    {#if useText}
      {#key crew.use}
        <button
          type="button"
          class={`clay ${styles.prompt}`}
          data-testid="crew-prompt"
          data-use={crew.use}
          data-plate={fingers ? 'finger' : 'key'}
          tabindex={-1}
          onpointerdown={press}
          onpointerup={release}
          onpointercancel={release}
          onpointerleave={release}
          onclick={assist}
          oncontextmenu={(e) => e.preventDefault()}
          {@attach molded('brass', 'plate')}
        >
          <img class={styles.finger} src={crew.use === 'wheel' || (crew.use === 'leave' && crew.state === 'helm') ? icons.iconWheel : crew.use === 'patch' ? icons.iconHammer : crew.use === 'scoop' || crew.use === 'throw' ? icons.iconWater : icons.iconUse} alt="" width="24" height="24" draggable="false" />
          <kbd class={styles.key} data-testid="crew-key">{key}</kbd>
          <Letters text={useText} dye="ink" stamped />
        </button>
      {/key}
    {/if}
  </div>
{/if}

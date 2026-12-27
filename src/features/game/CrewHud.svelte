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
  const topic = $derived(crew.swinging ? 'swing' : crew.danger && (crew.state === 'foot' || crew.state === 'air') ? 'fight' : crew.linked && crew.state === 'foot' ? 'board' : crew.state === 'row' ? 'row' : crew.haul ? 'haul' : crew.carry ? 'bucket' : crew.holes > 0 ? 'leak' : crew.state === 'helm' ? 'helm' : crew.state === 'gun' ? 'gun' : crew.state === 'swim' ? 'swim' : 'foot');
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
      case 'capstan':
      case 'weigh':
      case 'plank':
      case 'dive':
      case 'launch':
      case 'embark':
      case 'ashore':
      case 'dig':
      case 'lift':
      case 'drop':
      case 'stow':
      case 'rope':
      case 'cut':
      case 'swing':
      case 'plunder':
      case 'scuttle':
        return use[crew.use];
      default:
        return null;
    }
  });
  const useIcon = $derived.by(() => {
    switch (crew.use) {
      case 'wheel':
        return icons.iconWheel;
      case 'leave':
        return crew.state === 'helm' ? icons.iconWheel : icons.iconUse;
      case 'patch':
        return icons.iconHammer;
      case 'scoop':
      case 'throw':
      case 'dive':
        return icons.iconWater;
      case 'capstan':
      case 'weigh':
        return icons.iconAnchor;
      case 'launch':
      case 'embark':
        return icons.iconBoat;
      case 'ashore':
      case 'plank':
        return icons.iconLeave;
      case 'dig':
        return icons.iconShovel;
      case 'lift':
      case 'drop':
      case 'stow':
      case 'plunder':
        return icons.iconChest;
      case 'cut':
        return icons.iconSword;
      case 'rope':
      case 'swing':
        return icons.iconRope;
      case 'scuttle':
        return icons.iconWater;
      default:
        return icons.iconUse;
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
      const name = what === 'leak' || what === 'bucket' || what === 'haul' || what === 'board' ? what : `${what}:${touch ? 'touch' : pad ? 'pad' : 'keys'}`;
      if (touch && what !== 'foot' && what !== 'swim' && what !== 'leak' && what !== 'bucket' && what !== 'row' && what !== 'haul' && what !== 'fight' && what !== 'board' && what !== 'swing') return void (lesson = null);
      if ((shown[name] ?? 0) >= LESSONS) return void (lesson = null);
      shown[name] = (shown[name] ?? 0) + 1;
      const { tips, guide, leakTip, bucketTip, haulTip, rowTip, rowKeys, rowPad, fightTip, fightKeys, fightPad, boardTip, swingTip, swingKeys, swingPad } = i18n.t.voyage;
      lesson = what === 'swing' ? (touch ? swingTip : pad ? swingPad : swingKeys) : what === 'board' ? boardTip : what === 'fight' ? (touch ? fightTip : pad ? fightPad : fightKeys) : what === 'haul' ? haulTip : what === 'row' ? (touch ? rowTip : pad ? rowPad : rowKeys) : what === 'leak' ? leakTip : what === 'bucket' ? bucketTip : touch ? (what === 'swim' ? tips.swimKeys : guide.touch) : tips[`${what}${pad ? 'Pad' : 'Keys'}`];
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
    {#if crew.hp < 100 || crew.danger}
      <div
        class={`clay ${styles.water}`}
        data-testid="crew-hp"
        data-tone={crew.hp <= 30 ? 'bad' : crew.hp <= 60 ? 'warn' : 'good'}
        role="meter"
        aria-label={i18n.t.voyage.health}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={crew.hp}
        {@attach molded('deep', 'plate')}
      >
        <img src={icons.iconHeart} alt="" width="20" height="20" draggable="false" />
        <span class={styles.gauge}><span class={`${styles.level} ${styles.life}`} style:width={`${crew.hp}%`}></span></span>
        <span class={styles.pct} data-testid="crew-hp-pct">{crew.hp}%</span>
      </div>
    {/if}
    {#if lesson}
      <p class={`clay ${styles.lesson}`} data-testid="crew-lesson" {@attach molded('deep', 'plate')}>{lesson}</p>
    {/if}
    {#if crew.grapple}
      <button
        type="button"
        class={`clay ${styles.prompt}`}
        data-testid="crew-grapple"
        data-grapple={crew.grapple}
        data-plate={fingers ? 'finger' : 'key'}
        tabindex={-1}
        onpointerdown={(e) => {
          e.preventDefault();
          session.grapple();
        }}
        onclick={(e) => e.detail === 0 && session.grapple()}
        oncontextmenu={(e) => e.preventDefault()}
        {@attach molded('brass', 'plate')}
      >
        <img class={styles.finger} src={icons.iconRope} alt="" width="24" height="24" draggable="false" />
        <kbd class={styles.key} data-testid="crew-grapple-key">{device === 'gamepad' ? '↓' : 'G'}</kbd>
        <Letters text={crew.grapple === 'throw' ? i18n.t.voyage.grapple : i18n.t.voyage.letGo} dye="ink" stamped />
      </button>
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
          <img class={styles.finger} src={useIcon} alt="" width="24" height="24" draggable="false" />
          <kbd class={styles.key} data-testid="crew-key">{key}</kbd>
          <Letters text={useText} dye="ink" stamped />
        </button>
      {/key}
    {/if}
  </div>
{/if}

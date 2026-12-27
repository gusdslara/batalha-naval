<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n } from '../../i18n/index.svelte';
  import type { GameSession, HudState } from '../../game/GameSession';
  import type { Control, CrewButton } from '../../game/input/bindings';
  import { fingersSteer, inputMode } from '../../game/input/inputDevice';
  import { HELM_IDLE, TouchHelm, type HelmView } from '../../game/input/TouchHelm';
  import { icons } from '../../ui/icons.svelte';
  import styles from './TouchControls.module.css';

  let { session, hud }: { session: GameSession; hud: HudState } = $props();

  /** Cannon under each finger. Plain on purpose: the template never shows it. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const pressed = new Map<number, Control>();
  let helmView = $state.raw<HelmView>(HELM_IDLE);
  let stickEl = $state<HTMLDivElement | null>(null);
  /** On a voyage the same stick sails the ship, walks the pirate or aims a gun, by what the hands hold. */
  const duty = $derived(!hud.crew || hud.crew.state === 'helm' ? 'sail' : hud.crew.state === 'gun' ? 'aim' : 'walk');
  /** Share of the knob's travel from which the pirate runs. */
  const RUN_FROM = 0.9;
  let runs = false;
  const helm = new TouchHelm(
    (angle, thrust) => {
      if (duty === 'sail') return session.setTouchHeading(angle, thrust);
      const reach = angle === null ? 0 : thrust ? 1 : 0.55;
      const [x, y] = angle === null ? [0, 0] : [Math.cos(angle) * reach, -Math.sin(angle) * reach];
      if (duty === 'walk') session.setTouchMove(x, y);
      else session.setTouchLook(x, -y * 0.6);
    },
    (view) => {
      helmView = view;
      const travel = Math.max(24, (stickEl?.clientWidth ?? 0) * 0.36);
      const fast = duty === 'walk' && view.held && Math.hypot(view.knobX, view.knobY) / travel >= RUN_FROM;
      if (fast !== runs) session.setCrewControl('run', (runs = fast));
    },
  );
  /** Buttons of the pirate under each finger. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const crewPressed = new Map<number, CrewButton>();

  const running = $derived(hud.phase === 'running' && hud.choice === null);
  /** Somebody to fight is near and the pirate is on its feet: the cutlass, the guard, the pistol and the dodge come up around the jump. */
  const fighting = $derived(duty === 'walk' && !!hud.crew?.danger && hud.crew.state !== 'row' && hud.crew.state !== 'swim' && !hud.crew.haul);
  const main = $derived(
    duty === 'aim'
      ? ({ button: 'act', icon: icons.iconAim, label: i18n.t.voyage.fire } as const)
      : ({ button: 'jump', icon: icons.iconJump, label: i18n.t.voyage.jump } as const),
  );

  const guns = $derived([
    { control: 'fireLeft', icon: icons.iconFireLeft, slot: 'left', label: i18n.t.controls.ariaFireLeft },
    { control: 'fireFront', icon: icons.iconFireFront, slot: 'front', label: i18n.t.controls.ariaFireFront },
    { control: 'fireRight', icon: icons.iconFireRight, slot: 'right', label: i18n.t.controls.ariaFireRight },
    { control: 'ability', icon: icons.iconDash, slot: 'dash', label: i18n.t.controls.ariaDash },
  ] as const);

  const arrows = [
    { place: styles.dirUp, turn: -90 },
    { place: styles.dirRight, turn: 0 },
    { place: styles.dirDown, turn: 90 },
    { place: styles.dirLeft, turn: 180 },
  ];

  /** Lit when the stick points within 67.5 degrees of the arrow, so diagonals light two of them. */
  function isLit(turn: number) {
    return helmView.angle !== null && Math.cos(helmView.angle - (turn * Math.PI) / 180) > 0.383;
  }

  function releaseAll() {
    helm.release();
    for (const control of pressed.values()) session.setTouchControl(control, false);
    pressed.clear();
    for (const button of crewPressed.values()) session.setCrewControl(button, false);
    crewPressed.clear();
    session.setTouchHeading(null, false);
    session.setTouchMove(0, 0);
    session.setTouchLook(0, 0);
    if (runs) session.setCrewControl('run', (runs = false));
  }

  // The stick changes its duty when the pirate takes or leaves a post: nothing held carries over.
  $effect(() => {
    void duty;
    untrack(releaseAll);
  });

  function crewDown(button: CrewButton, event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    if (!running) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    crewPressed.set(event.pointerId, button);
    session.setCrewControl(button, true);
  }

  function crewUp(event: PointerEvent) {
    const button = crewPressed.get(event.pointerId);
    if (!button) return;
    crewPressed.delete(event.pointerId);
    session.setCrewControl(button, false);
  }

  function crewAssist(button: CrewButton, event: MouseEvent) {
    if (event.detail !== 0 || !running) return;
    session.setCrewControl(button, true);
    setTimeout(() => session.setCrewControl(button, false), 60);
  }

  // Depends on the phase alone: what releasing reads and writes must not run this again.
  $effect(() => {
    if (!running) untrack(releaseAll);
  });
  $effect(() => releaseAll);
  $effect(() => inputMode.subscribe(() => {
    if (!fingersSteer()) releaseAll();
  }));

  function onStickDown(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!running) return;
    event.preventDefault();
    const stick = event.currentTarget;
    if (helm.down(event.pointerId, event.clientX, event.clientY, stick.getBoundingClientRect())) stick.setPointerCapture(event.pointerId);
  }

  function onStickMove(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    helm.move(event.pointerId, event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
  }

  const onStickUp = (event: PointerEvent) => helm.up(event.pointerId);

  function down(control: Control, event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    if (!running) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.set(event.pointerId, control);
    session.setTouchControl(control, true);
  }

  function up(event: PointerEvent) {
    const control = pressed.get(event.pointerId);
    if (!control) return;
    pressed.delete(event.pointerId);
    if (![...pressed.values()].includes(control)) session.setTouchControl(control, false);
  }

  /** Screen readers and switch access activate buttons with a click that no pointer made (detail 0). */
  function onAssistiveClick(control: Control, event: MouseEvent) {
    if (event.detail !== 0 || !running) return;
    session.setTouchControl(control, true);
    session.setTouchControl(control, false);
  }
</script>

{#snippet crewButton(button: CrewButton, icon: string, label: string, kind: string)}
  <button
    type="button"
    class={`clay-disc ${styles.button}`}
    data-crew={button}
    data-kind={kind}
    aria-label={label}
    tabindex={-1}
    disabled={!running}
    onpointerdown={(e) => crewDown(button, e)}
    onpointerup={crewUp}
    onpointercancel={crewUp}
    onlostpointercapture={crewUp}
    onclick={(e) => crewAssist(button, e)}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <img src={icon} alt="" width="30" height="30" draggable="false" />
  </button>
{/snippet}

<div class={styles.controls} data-testid="touch-controls" data-duty={duty}>
  {#if hud.crew}
    <div class={styles.aux} role="group" aria-label={i18n.t.voyage.actions}>
      {@render crewButton('swap', icons.iconSwap, i18n.t.voyage.swap, 'aux')}
      {#if duty === 'sail'}{@render crewButton('camera', icons.iconCamera, i18n.t.voyage.camera, 'aux')}{/if}
    </div>
  {/if}
  <div
    bind:this={stickEl}
    class={`clay-disc ${styles.joystick}`}
    role="group"
    data-testid="helm"
    aria-label={duty === 'sail' ? i18n.t.controls.helmGroup : duty === 'walk' ? i18n.t.voyage.walkStick : i18n.t.voyage.aimStick}
    aria-describedby="helm-help"
    data-active={helmView.held || undefined}
    data-disabled={!running || undefined}
    data-covered={hud.covered.stick || undefined}
    onpointerdown={onStickDown}
    onpointermove={onStickMove}
    onpointerup={onStickUp}
    onpointercancel={onStickUp}
    onlostpointercapture={onStickUp}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <span id="helm-help" class="visually-hidden">{i18n.t.controls.touchHelm}</span>
    {#each arrows as { place, turn } (turn)}
      <img
        class={`${styles.dirIcon} ${place}`}
        style={`rotate: ${turn + 90}deg`}
        data-on={isLit(turn) || undefined}
        src={icons.iconForward}
        alt=""
        width="18"
        height="18"
        draggable="false"
      />
    {/each}
    <span
      class={`clay-disc ${styles.knob}`}
      style={`transform: translate(${helmView.knobX}px, ${helmView.knobY}px)`}
      aria-hidden="true"
    ></span>
  </div>

  {#if duty !== 'sail'}
    <div class={styles.cluster} role="group" aria-label={i18n.t.voyage.actions} data-fight={fighting || undefined}>
      {#if fighting}
        {@render crewButton('guard', icons.iconGuard, i18n.t.voyage.guard, 'fight')}
      {/if}
      {@render crewButton(main.button, main.icon, main.label, 'main')}
      {#if fighting}
        {@render crewButton('act', icons.iconSword, i18n.t.voyage.attack, 'fight')}
        {@render crewButton('shoot', icons.iconAim, i18n.t.voyage.shoot, 'fight')}
        {@render crewButton('dodge', icons.iconDodge, i18n.t.voyage.dodge, 'fight')}
      {/if}
    </div>
  {:else}
  <div class={styles.cluster} role="group" aria-label={i18n.t.controls.cannonsGroup} data-covered={hud.covered.guns || undefined}>
    {#each guns as { control, icon, slot, label } (control)}
      <button
        type="button"
        class={`clay-disc ${styles.button}`}
        data-control={control}
        data-ready={hud.weaponsReady[slot]}
        aria-label={label}
        tabindex={-1}
        disabled={!running}
        onpointerdown={(e) => down(control, e)}
        onpointerup={up}
        onpointercancel={up}
        onlostpointercapture={up}
        onclick={(e) => onAssistiveClick(control, e)}
        oncontextmenu={(e) => e.preventDefault()}
      >
        <img src={icon} alt="" width="30" height="30" draggable="false" />
        {#if !hud.weaponsReady[slot]}
          {#key hud.fireSerial[slot]}
            <span class={styles.reload} data-paused={!running || undefined} style={`--reload: ${hud.cooldownSec[slot]}s`}></span>
          {/key}
        {/if}
      </button>
    {/each}
  </div>
  {/if}
</div>

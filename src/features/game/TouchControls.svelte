<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n } from '../../i18n/index.svelte';
  import type { GameSession, HudState } from '../../game/GameSession';
  import type { Control } from '../../game/input/bindings';
  import { fingersSteer, inputMode } from '../../game/input/inputDevice';
  import { HELM_IDLE, TouchHelm, type HelmView } from '../../game/input/TouchHelm';
  import { icons } from '../../ui/icons.svelte';
  import styles from './TouchControls.module.css';

  let { session, hud }: { session: GameSession; hud: HudState } = $props();

  /** Cannon under each finger. Plain on purpose: the template never shows it. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const pressed = new Map<number, Control>();
  let helmView = $state.raw<HelmView>(HELM_IDLE);
  const helm = new TouchHelm(
    (angle, thrust) => session.setTouchHeading(angle, thrust),
    (view) => (helmView = view),
  );

  const running = $derived(hud.phase === 'running' && hud.choice === null);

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

<div class={styles.controls} data-testid="touch-controls">
  <div
    class={`clay-disc ${styles.joystick}`}
    role="group"
    data-testid="helm"
    aria-label={i18n.t.controls.helmGroup}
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
</div>

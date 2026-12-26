<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import { appState } from '../../app/appState.svelte';
  import { bindTestApi, MATES_OVERRIDE, PLAYER_HP_OVERRIDE, START_MANUAL } from '../../game/bridge/testApi';
  import { controlVars, layoutControls, type ViewportInfo } from '../../game/config/controlLayout';
  import { createMatchConfig, createVoyageConfig } from '../../game/config/gameplay';
  import { readViewport } from '../../game/config/readViewport';
  import { GameSession, type MatchSummary } from '../../game/GameSession';
  import { takeSea } from '../../game/nextSea';
  import { inputMode } from '../../game/input/inputDevice';
  import { mountClay } from '../../game/renderer/clayHost';
  import { isReducedMotion } from '../../ui/reducedMotion';
  import Button from '../../ui/Button.svelte';
  import MatchUi from './MatchUi.svelte';
  import styles from './GameScreen.module.css';

  /** Long enough to watch the ship go under and then read the banner. */
  const END_BANNER_MS = 2400;

  let screenEl = $state<HTMLDivElement | null>(null);
  let hostEl = $state<HTMLDivElement | null>(null);
  let session = $state.raw<GameSession | null>(null);
  let failed = $state(false);

  /** One geometry for the camera's signs and for the controls: the stylesheet only reads these variables. */
  function writeControlVars(view: ViewportInfo) {
    for (const [name, value] of Object.entries(controlVars(layoutControls(view)))) screenEl?.style.setProperty(name, value);
  }

  /** Middle of the score counter in canvas pixels: the "+1" flies there. */
  function scoreAnchor() {
    const box = screenEl?.querySelector('[data-testid="hud-score"]')?.getBoundingClientRect();
    const canvas = hostEl?.getBoundingClientRect();
    return box && canvas ? { x: box.left + box.width / 2 - canvas.left, y: box.top + box.height / 2 - canvas.top } : null;
  }

  /** On a voyage a finger dragged over the sea turns the camera; the first one down owns it until it lifts. */
  function watchLook(host: HTMLElement, game: GameSession) {
    let owner: number | null = null;
    let last = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || owner !== null || !game.world.crew) return;
      owner = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== owner) return;
      game.dragCamera(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === owner) owner = null;
    };
    host.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }

  $effect(() => {
    const host = hostEl;
    if (!host) return;
    writeControlVars(readViewport(host.clientWidth, host.clientHeight));
    return mountClay(
      host,
      (app) => {
        writeControlVars(readViewport(app.screen.width, app.screen.height));
        const { seed, arena } = takeSea();
        const created = new GameSession({
          app,
          config: appState.mode === 'adventure' ? createVoyageConfig({ playerMaxHp: PLAYER_HP_OVERRIDE, arena, mates: MATES_OVERRIDE }) : createMatchConfig(appState.settings, { playerMaxHp: PLAYER_HP_OVERRIDE, arena }),
          seed,
          reducedMotion: isReducedMotion(),
          readView: readViewport,
          scoreAnchor,
          onEnded: (summary: MatchSummary) => {
            const voyage = summary.mode === 'adventure';
            created.after(END_BANNER_MS, () => appState.navigate(voyage ? 'voyage' : 'result'));
            if (voyage) appState.recordVoyage(summary);
            else appState.recordMatch(summary);
          },
        });
        if (START_MANUAL) created.setManualClock(true);
        created.attachMouseTarget(host);
        const unlook = watchLook(host, created);
        created.start();
        session = created;
        bindTestApi(created);
        const unwatch = inputMode.subscribe(() => {
          writeControlVars(readViewport(host.clientWidth, host.clientHeight));
          created.refreshControls();
        });
        return {
          resize: (w, h) => {
            writeControlVars(readViewport(w, h));
            created.resize(w, h);
          },
          destroy: () => {
            unwatch();
            unlook();
            bindTestApi(null);
            created.destroy();
            session = null;
          },
        };
      },
      (error) => {
        console.error('The match could not start.', error);
        failed = true;
      },
    );
  });
</script>

<div bind:this={screenEl} data-match class={styles.screen}>
  <div bind:this={hostEl} class={styles.canvasHost}></div>
  {#if failed}
    <div role="alert" class={styles.fatal}>
      <p>{i18n.t.game.webglError}</p>
      <Button onclick={() => appState.navigate('menu')} text={i18n.t.game.mainMenu} />
    </div>
  {/if}
  {#if session}
    <MatchUi
      {session}
      onRestart={appState.startMatch}
      onQuit={() => appState.navigate('menu')}
    />
  {/if}
</div>

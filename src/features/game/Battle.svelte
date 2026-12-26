<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import { appState } from '../../app/appState.svelte';
  import { bindTestApi, FIXED_SEED, PLAYER_HP_OVERRIDE, START_MANUAL } from '../../game/bridge/testApi';
  import { planArena } from '../../game/config/arena';
  import { controlVars, layoutControls, type ViewportInfo } from '../../game/config/controlLayout';
  import { createMatchConfig } from '../../game/config/gameplay';
  import { readViewport } from '../../game/config/readViewport';
  import { GameSession, type MatchSummary } from '../../game/GameSession';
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

  /** One geometry for the arena plan and for the controls: the stylesheet only reads these variables. */
  function writeControlVars(view: ViewportInfo) {
    for (const [name, value] of Object.entries(controlVars(layoutControls(view)))) screenEl?.style.setProperty(name, value);
  }

  /** Middle of the score counter in canvas pixels: the "+1" flies there. */
  function scoreAnchor() {
    const box = screenEl?.querySelector('[data-testid="hud-score"]')?.getBoundingClientRect();
    const canvas = hostEl?.getBoundingClientRect();
    return box && canvas ? { x: box.left + box.width / 2 - canvas.left, y: box.top + box.height / 2 - canvas.top } : null;
  }

  $effect(() => {
    const host = hostEl;
    if (!host) return;
    writeControlVars(readViewport(host.clientWidth, host.clientHeight));
    return mountClay(
      host,
      (app) => {
        // The arena is planned once, for the screen the match starts on. A resize only re-places it.
        const view = readViewport(app.screen.width, app.screen.height);
        writeControlVars(view);
        const created = new GameSession({
          app,
          config: createMatchConfig(appState.settings, { playerMaxHp: PLAYER_HP_OVERRIDE, arena: planArena(view) }),
          seed: FIXED_SEED ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0,
          reducedMotion: isReducedMotion(),
          readView: readViewport,
          scoreAnchor,
          onEnded: (summary: MatchSummary) => {
            created.after(END_BANNER_MS, () => appState.navigate('result'));
            appState.recordMatch(summary);
          },
        });
        if (START_MANUAL) created.setManualClock(true);
        created.attachMouseTarget(host);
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

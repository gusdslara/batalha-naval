# Architecture

This document explains how Pirate Battle is put together and why. The guiding rule: **the game runs in plain TypeScript, PixiJS draws it, React frames it** — each layer only talks to the next through narrow, explicit interfaces.

```mermaid
flowchart LR
  subgraph Browser
    Input["InputController\nkeyboard + touch → InputState"] --> Session
    Config["GameplayConfig snapshot"] --> Session
    subgraph Session["GameSession (one match)"]
      Loop["FixedStepLoop\n60 Hz accumulator"] --> World["World / stepWorld()\npure TS, seeded PRNG"]
      World -- "GameEvent[]" --> Renderer["BattleRenderer\nPixiJS, imperative"]
      World -- "GameEvent[]" --> Audio["AudioEngine\nWeb Audio"]
      World -- "discrete changes" --> Store["Store&lt;HudState&gt;"]
    end
    Store -- useSyncExternalStore --> React["React UI\nHUD · dialogs · menus"]
    React -- "finishMatch()" --> Outbox["Outbox\n(localStorage)"]
    Outbox --> Mutation["TanStack mutation\nAxios + Idempotency-Key"]
    React -- "useQuery + AbortSignal" --> Axios["Axios /api/*"]
    Mutation --> Axios
    Axios --> MSW["MSW service worker\nhandlers + scenarios + mock DB"]
  end
```

## 1. Layers and responsibilities

| Layer | Folder | Knows about | Never touches |
| --- | --- | --- | --- |
| Rules | `src/game/simulation` | config, input snapshot | DOM, PixiJS, React, time |
| Match orchestration | `src/game/GameSession.ts` | simulation, renderer, input, audio, store | React components |
| Rendering | `src/game/renderer` | World (read-only), textures | rules, React state |
| Input | `src/game/input` | DOM keyboard events, touch commands | rules |
| UI | `src/features`, `src/ui`, `src/app` | Store snapshots, commands (`pause`, `resume`, `setTouchControl`) | Pixi objects, per-frame data |
| Data | `src/api`, `src/mocks`, `src/features/records` | contracts | gameplay |

## 2. React ↔ PixiJS integration

- **One owner per Pixi application**: `usePixiApp(hostRef, setup)` creates the `Application`, appends its canvas, wires a `ResizeObserver`, and destroys everything on unmount.
- **Strict Mode safe**: React 19 mounts → unmounts → remounts effects in development. `app.init()` is async, so the hook keeps a `disposed` flag; if cleanup runs while `init()` is pending, the instance is destroyed as soon as it resolves and `setup` never runs. No orphan ticker, listener or WebGL context is left behind (also verified by the memory cycles in [docs/PERFORMANCE.md](docs/PERFORMANCE.md): exactly one canvas, flat listener count).
- **Sizing and density**: the canvas fills its host; the renderer resolution follows `devicePixelRatio` capped at 2. The 1280 × 720 logical arena is letter-boxed with `fitWorld()` (uniform scale, centred), so proportions, input and arena limits never depend on the screen. On phones the touch controls live in the side bars this creates.
- **No per-frame React renders**: the simulation pushes to `Store<HudState>` only when a displayed value changes (score, whole seconds, HP, weapon ready/reloading, phase). The reload rings are CSS animations keyed by a "fire serial", so they animate without React. Health bars above every ship are drawn in PixiJS.
- **Menus** reuse the same renderer (scenery only, 12 fps) as a living backdrop; it also warms the asset cache so *Play* starts instantly.

## 3. Simulation loop

- `stepWorld(world, input)` advances exactly **1/60 s**. It is pure: given the same seed, config and inputs it produces the same world (unit-tested).
- `FixedStepLoop` converts display frame deltas into whole steps (accumulator, frame delta clamped to 100 ms, max 6 steps per frame to avoid a spiral of death). The leftover fraction `alpha` lets the renderer interpolate poses, so 120/144 Hz screens are smooth while rules stay identical.
- Time is counted in **integer ticks** (`elapsedMs = tick × 1000/60`); spawns use a `nextSpawnTick` so intervals never drift.
- Step order: snapshot previous poses → player cooldowns, steering, movement, firing → enemy AI, movement → remove finished wrecks → ship contacts (Chaser ram, separation) → projectiles (swept hits) → spawner → tick++ → warnings → end conditions.
- **End of match** (time or HP) freezes everything: projectiles are cleared, `stepWorld` becomes a no-op, input is disabled. The renderer keeps showing the last frame under the end banner.
- **Pause** is not a rule: `GameSession` stops stepping, disables input (held keys are released), resets the accumulator on pause *and* resume, and drops the ticker to 12 fps. Nothing that happened while paused can leak into the next step. Pausing triggers: `P`/`Esc`, the HUD button, `window.blur`, `visibilitychange → hidden`, and portrait orientation on touch devices. Resuming always requires an explicit action.

## 4. Movement, AI and collisions

- **Ships** are circles (radius ~20–22) moving along their heading. Speed eases towards a target (acceleration when thrusting, drag when coasting); turn rate scales with speed (`turnAtRest` keeps a little rudder when stopped).
- **Islands** are rounded rectangles described in the config. A signed-distance function (`roundedRectSdf`) gives both the penetration depth and the outward normal:
  - *Ship vs island*: push the ship out along the normal. The tangential part of the motion is kept, so ships **slide along the shore** instead of sticking.
  - *Projectile vs island*: the segment travelled this step is **sphere-traced** against the SDF, so fast shots cannot tunnel through corners.
- **Projectile vs ship**: segment–circle intersection on the swept path; the earliest contact (ship or island) wins. A projectile applies damage **once** (`alive = false` immediately) and is removed; it also expires by lifetime (splash) or leaves the arena.
- **Ship vs ship**: Chaser contact = explosion (damage to the player, no score); Shooter/player and enemy/enemy contacts are separated.
- **Chaser**: steers at the player with look-ahead avoidance (probe point in front; island normals and arena edges bend the desired heading).
- **Shooter**: approaches until `preferredRange`, slows down, keeps its bow on the player and fires the bow gun when the player is within `attackRange`, roughly ahead (`aimTolerance`) and in line of sight (no island on the line). The renderer telegraphs the shot with a red thread for the last 0.6 s of reload.
- **Spawner**: first spawn after 1.5 s, then every *spawn time*. The first two spawns are Chaser then Shooter (both types guaranteed early), later ones are weighted. Positions are sampled near the arena rim, rejected if closer than 380 u to the player, overlapping an island or another ship; if no safe point exists the spawner retries next step. At most 8 enemies alive.
- **Scoring**: only `destroyEnemy(…, byPlayer = true)` increments the score, and only on the alive → destroyed transition, so wrecks can't be scored twice and rams never score.

## 5. Rendering and resources

- **Assets** (`loadGameAssets`): the tile sheet (retina variant above DPR 1.25), the ships atlas PNG and its XML are fetched with progress, decoded with `createImageBitmap`, and turned into Pixi textures once. The promise is cached for the whole session and **reused by every match**; on failure the cache is cleared so *Try again* performs real requests. The game screen shows a progress bar, an error with *Try again* / *Main Menu*, and only starts combat with everything loaded.
- **Scene graph**: `viewport → world (felt filter) → water · shadows · markers · props (puff filter: islands + ships) · projectiles · particles`, plus an unfiltered `overlay` for health bars and telegraphs (kept crisp for legibility).
- **Felt look**: the world pass reads a pre-generated, seeded felt swatch (one texture fetch per pixel, no procedural noise), adds matte colour and grain, and offsets UVs by a low-frequency read whose seed steps at 12 fps (the "boil"). The puff pass derives a top-left lit bevel from the alpha gradient of props. Both respect `prefers-reduced-motion` (no boil, no jitter, no screen shake).
- **Damage stages**: hull textures switch at > 66 %, > 33 %, > 0 % HP and to the charred wreck at 0; stage ≥ 1 smokes, stage 2 burns. Wrecks sink (tilt, shrink, fade) for 1.6 s with no collisions.
- **Pooling**: particles (`ParticleSystem`, capped at 400) and projectile sprites are pooled; ship views are created per ship id and destroyed with it. Graphics generated by the renderer (puff, ring, water) are tracked and destroyed in `destroy()`. Shared atlas textures are left alone on `app.destroy(…, { texture: false })` because the next match reuses them.
- **Teardown** (`GameSession.destroy`): remove ticker callback, window/document listeners, input listeners, audio loops, renderer objects; then the hook destroys the Pixi app and disconnects the `ResizeObserver`.
- **Game feel (`renderer/juice.ts`)**: presentation-only and driven by simulation events, so rules never change. A `Camera` adds a recoil kick opposite each player shot, damped *directional* shake (towards the impact), and a 70–90 ms hit-stop with a soft flash on kills and rams: ship poses and particles hold while the fixed-step simulation and the match clock keep running. Broadsides are simulated as one volley but rendered as a 50 ms ripple of muzzle flashes with lingering smoke; hulls recoil on firing. `FloatingText` pools `BitmapText` labels for damage numbers and a "+1" that flies to the score counter (the HUD counter pops when it lands). Chasers show a "!" once they commit to a ram; Shooters draw a reticle on the player that tightens as their shot readies. Wrecks bubble and shed planks while sinking. Everything respects `prefers-reduced-motion` (no kick, shake, hit-stop or flash).
- **Manual clock and presentation time**: under the test clock, `advance(ms)` ages particles and labels by the simulated time but settles the camera and holds the 12 fps beat, so screenshots stay deterministic. Presentation timers (the 1.6 s end banner before the result screen) also run on the session clock (`GameSession.after`), not on `setTimeout`, so tests are free of real-time races.

## 6. Input

`InputController` keeps two sets of held controls (keyboard and touch) and exposes a merged `InputState` per step.

- Keyboard listeners are attached only while a match is running and ignore events coming from form fields or dialogs, so the menus stay fully keyboard-accessible and `Space`/arrows never scroll or click buttons during play.
- Touch buttons use pointer events with `setPointerCapture`; each pointer is tracked independently (true multi-touch). `touch-action: none` prevents browser gestures.
- Pause/blur call `disable()`, which also clears everything held.

## 7. Persistence (localStorage)

| Key | Content | Written by |
| --- | --- | --- |
| `pirate-battle:settings:v1` | session time, spawn time | Options |
| `pirate-battle:player:v1` | `playerId` (UUID), captain name | first visit / Options |
| `pirate-battle:audio:v1` | volumes, mute | Options |
| `pirate-battle:last-result:v1` | last completed `MatchRecord` + seed | `finishMatch` |
| `pirate-battle:outbox:v1` | pending submissions + recently saved ids | outbox |
| `pirate-battle:mock-db:v1` | the mock server's confirmed records | MSW handlers |
| `pirate-battle:network-lab:v1` | scenario + latency seed | Network Lab |
| `sessionStorage: pirate-battle:screen:v1` | last non-combat screen (options/result) | navigation |

A refresh during combat lands on the menu (the match is abandoned and never recorded). A refresh on the result screen shows the same result again.

## 8. Ranking and Match History

### Contracts (`src/api/contracts.ts`)

```ts
interface MatchRecord {
  matchId: string;           // UUID, also the Idempotency-Key
  playerId: string; playerName: string;
  endedAt: string;           // ISO-8601
  score: number;
  durationMs: number;        // effective active play time
  endReason: 'time_up' | 'destroyed';
  config: { sessionTimeSec: number; spawnIntervalSec: number };
}
GET  /api/ranking?page&pageSize&sessionTimeSec&spawnIntervalSec → Page<RankingEntry>
GET  /api/players/:playerId/matches?page&pageSize             → Page<MatchRecord>
POST /api/matches   (Idempotency-Key: matchId)                 → 201 { record, duplicate: false } | 200 { record, duplicate: true }
```

- **Fair ranking**: only matches with the **same configuration** are compared (the panel has a setup filter, defaulting to yours). Order: score ↓, effective duration ↑, earlier `endedAt`, then `matchId` — fully deterministic (`compareRanking`).
- **Queries**: `useRanking` / `useHistory` pass TanStack's `AbortSignal` to Axios, so changing page/filter/tab cancels the superseded request; `keepPreviousData` keeps the table on screen with an *updating* hint; `refetchOnMount: 'always'` refreshes a tab every time it is shown; pagination uses the *requested* page so fast clicks never get lost. Retries: twice for network/5xx, never for 4xx.
- **Mutation**: `useSubmitMatch` invalidates both `['ranking']` and `['history']` on settle (any in-flight refetch is cancelled and restarted, so late responses can't overwrite fresh data). It retries once for transient failures with the same key.

### Outbox (`src/features/records`)

```mermaid
stateDiagram-v2
  [*] --> pending: finishMatch()
  pending --> syncing: due (immediately, backoff, Retry now, back online)
  syncing --> saved: 200/201 (duplicate or not)
  syncing --> pending: timeout / network / 5xx (backoff 3 s → 60 s)
  syncing --> failed: 4xx
  failed --> pending: Retry now
  saved --> [*]
```

- Entries persist in localStorage; an entry found as `syncing` after a reload becomes `pending`.
- `OutboxSync` (mounted once at the app root) sends due entries one at a time — also during matches — so a pending record never blocks playing.
- The result screen and the menu show the status (*Saving…*, *Saved*, *Not saved yet — will retry automatically*, *Could not be saved*) with *Retry now*.
- **Idempotency end-to-end**: the server deduplicates by `matchId`; a resend after *timeout-after-save* returns the stored record, so the history and ranking contain it exactly once (E2E flow 12).

## 9. MSW

- One handler set (`src/mocks/handlers.ts`) serves dev, Playwright and the published build; the worker starts before React renders (`main.tsx`). If the service worker cannot start, the game still runs and the tabs show their error state.
- The mock DB persists confirmed records and is seeded with deterministic fixtures (Mulberry32). Scenarios (`src/mocks/scenarios.ts`) are read on every request from localStorage or `?scenario=`, so a refresh keeps the selected failure. *Reset mock server* restores fixtures and the `success` scenario.

## 10. Testing strategy

- **Unit** (`bun test`): simulation rules and the loop — fast, deterministic, no browser.
- **E2E** (Playwright): real production build, real MSW worker, real inputs (keyboard, CDP multi-touch), real rendering. The only instrumentation is `window.__PIRATE_BATTLE_TEST__` (enabled by `?testMode=1`): read state, freeze/advance the clock, read recent events. With `manualClock=1` matches start frozen at tick 0, so every run with the same seed is identical. The profiler alone adds `playerHp=N` (a gameplay-config value, test mode only) so its bot always plays the full three minutes. A small bot policy (`e2e/support/bot.ts`) plays full matches through the keyboard.
- **Visual regression**: menu, arena (seeded, frozen clock) and result, with reduced motion to freeze the boil; baselines are versioned per project.

## Balancing decisions

Balancing was tuned with the same bot policy running headless thousands of steps per second (seeded, no browser):

- A naive bot that never dodges survives a median ~68 s of the default 120 s / 3 s setup and wins ~50 % of 120 s / 5 s matches — tense for an arcade round while leaving room for players who use broadsides and dodge.
- Chasers are fragile (2 bow hits) but costly if ignored (20 damage, no score); Shooters are sturdier (3 bow hits) and chip damage from range, which pushes players to keep moving and use the broadsides.
- Max 8 alive enemies keeps the arena readable even with 1 s spawns.

## Known limitations

- Ranking/history are client-side mocks by design (per brief); "other players" are fixtures.
- Audio starts after the first user gesture (browser policy).
- Headless CI without a GPU renders WebGL in software: correct but slow, so the E2E suite uses a frozen clock and generous timeouts; performance numbers come from the GPU profile, not from CI.
- Mobile supports landscape only for combat (menus adapt to portrait).

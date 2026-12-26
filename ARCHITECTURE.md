# Architecture

This document explains how Pirate Battle is put together and why. The guiding rule: **the game runs in plain TypeScript, Three.js draws it, Svelte frames it** — each layer only talks to the next through narrow, explicit interfaces.

```mermaid
flowchart LR
  subgraph Browser
    Input["InputController\nkeyboard, mouse, gamepad, stick → InputState"] --> Session
    Plan["layoutControls() + planArena()\nscreen → controls and arena"] --> Config
    Config["GameplayConfig snapshot"] --> Session
    subgraph Session["GameSession (one match)"]
      Loop["FixedStepLoop\n60 Hz accumulator"] --> World["World / stepWorld()\npure TS, seeded PRNG"]
      World -- "GameEvent[]" --> Renderer["BattleRenderer\nThree.js on WebGPU, imperative"]
      World -- "GameEvent[]" --> Audio["AudioEngine\nWeb Audio"]
      World -- "discrete changes" --> Store["Store&lt;HudState&gt;"]
    end
    Kit["ClayKit\nmeshes modelled by Rust/WASM in workers"] --> Renderer
    Store -- subscribe --> UI["Svelte UI\nHUD · dialogs · menus"]
    UI -- "recordMatch()" --> Outbox["Outbox\n(localStorage)"]
    Outbox --> Mutation["TanStack mutation\nAxios + Idempotency-Key"]
    UI -- "createQuery + AbortSignal" --> Axios["Axios /api/*"]
    Mutation --> Axios
    Axios --> MSW["MSW service worker\nhandlers + scenarios + mock DB"]
  end
```

## 1. Layers and responsibilities

| Layer | Folder | Knows about | Never touches |
| --- | --- | --- | --- |
| Screen geometry | `src/game/config` (`arena.ts`, `controlLayout.ts`) | viewport size, safe-area insets, touch or not | DOM, Three.js, Svelte |
| Rules | `src/game/simulation` | config, input snapshot | DOM, Three.js, Svelte, time |
| Match orchestration | `src/game/GameSession.ts` | simulation, renderer, input, audio, store | Svelte components |
| Rendering | `src/game/renderer` | World (read-only), clay models | rules, UI state |
| Input | `src/game/input` | DOM keyboard and mouse events, Gamepad API, touch commands | rules |
| Clay | `kiln`, `src/clay`, `src/ui/clay`, `src/game/renderer/clay` | shapes, light, materials | rules |
| UI | `src/features`, `src/ui`, `src/app` | Store snapshots, commands (`pause`, `resume`, `setTouchControl`) | Three.js objects, per-frame data |
| Data | `src/api`, `src/mocks`, `src/features/records` | contracts | gameplay |

## 2. Any screen: arena, controls and turning

The sea has to reach all four edges of any screen, and nothing important may hide under a thumb or a notch. Everything starts from one description of the screen, `ViewportInfo` (size, safe-area insets, touch or not), read by `readViewport()`.

1. **`layoutControls(view)`** is the only source of HUD and touch-control geometry. It returns the safe rectangle, the areas of the HUD groups, stick and cannons, and their sizes. `controlVars()` hands the sizes to the stylesheets as `--ctl-*` variables, so CSS and arena can never disagree. All safe-area insets go through the `--safe-*` variables of `theme.css`. Below 320 px (folded phones) the controls shrink under their usual minimums. On large windows without touch `uiScale()` lets plates, menus and dialogs grow up to 1.8 times, along with the sea; the stylesheets use it as `zoom: var(--ui)`.
2. **`planArena(view)`** gives the arena the aspect ratio of the **whole** screen (1:3.6 to 3.6:1), notch included, so ships sail up to every edge; only the HUD and the controls stay in the safe area. It always has the same **area** (1280 × 720 units), so enemy density and scores stay comparable. The four islands keep clear of the HUD, the thumbs and the player's first course north. 1280 × 720 without touch gives the classic layout.
3. The plan is made **once, when the match starts**, and frozen in the match config. It is a rule of that match: changing it in combat would move islands and limits under the ships.
4. **`placeArena()`** (`renderer/stage.ts`) fits that arena into the screen of the moment. The sea is always drawn over the whole canvas, also outside the arena. Where the arena limit lies well inside the screen (a resized window), a clay rope marks it.

**Turning the device.** When a quarter turn makes the arena clearly larger (15 %), the *field* is drawn turned by 90°. The arena stays the same and still fills the screen. Three spaces keep this simple: *field* (simulation), *stage* (origin at the arena centre, axes along the screen) and *canvas* (CSS pixels). Sea, islands, bars and text live in stage space and stay upright; ships, shots and effects live in the turned field. The simulation never knows. The direction stick gives an angle on *screen*, which `screenToFieldAngle()` converts on every step, so pointing right always sails right. The match pauses with the reason `orientation`, because the player has to find the controls again. Resizing a desktop window only re-places the arena.

## 3. Svelte and Three.js

- **One studio, one scene at a time**: `mountClay(host, setup, onError)` (`renderer/clayHost.ts`) opens the shared `Studio` once, puts its canvas into the host and wires a `ResizeObserver`. It returns the teardown function, which is exactly what an `$effect` expects.
- **Safe teardown**: opening the studio is async. If the component is gone before it settles, `setup` never runs. Teardown takes the canvas out of the page and keeps the studio for the next scene; a lost graphics device disposes of it and the next scene opens a new one.
- **Sizing and density**: the canvas always has the size of its host, the full viewport. It is added to the page only after its first picture is drawn, because an undrawn canvas is black, and only after its shaders are compiled. Its resolution follows `devicePixelRatio`, capped by the quality tier (at most 2, and 3 million pixels), so large dense screens lose sharpness before they lose frames. A resize draws at once instead of showing an empty frame, and the clear colour is the colour of the sea.
- **No per-frame UI updates**: the simulation pushes to `Store<HudState>` only when a displayed value changes (score, whole seconds, HP, weapon ready, phase, covered controls). The reload rings are CSS animations keyed by a "fire serial".
- **Screen state** lives in one runes class (`app/appState.svelte.ts`); translations in another (`i18n/index.svelte.ts`).
- **Menus** use the same renderer at 12 fps as a living backdrop, with the arena plan of the next match. So its islands and models are normally ready before the player presses *Play*.

## 4. Simulation loop

- `stepWorld(world, input)` advances exactly **1/60 s**. It is pure: given the same seed, config and inputs it produces the same world (unit-tested).
- `FixedStepLoop` converts display frame deltas into whole steps (accumulator, frame delta clamped to 100 ms, max 6 steps per frame to avoid a spiral of death). The leftover fraction `alpha` lets the renderer interpolate poses, so 120/144 Hz screens are smooth while rules stay identical.
- Time is counted in **integer ticks** (`elapsedMs = tick × 1000/60`); spawns use a `nextSpawnTick` so intervals never drift.
- Step order: snapshot previous poses → player cooldowns, steering, movement, firing → enemy AI, movement → remove finished wrecks → ship contacts (Chaser ram, separation) → projectiles (swept hits) → spawner → tick++ → warnings → end conditions.
- **End of match** (time or HP) stops the rules: projectiles are cleared, `stepWorld` becomes a no-op, input is disabled. Only the last wrecks still go under (`stepWrecks`), behind the end banner. Ships still afloat get their previous pose set to the current one, or the interpolation would keep moving them.
- **Pause** is not a rule: `GameSession` stops stepping, disables input (held keys are released), resets the accumulator on pause *and* resume, and drops the ticker to 12 fps. Nothing that happened while paused can leak into the next step. Pausing triggers: `P`/`Esc`, `Start` on a gamepad, the HUD button, `window.blur`, `visibilitychange → hidden`, and a turn of the device. Resuming always requires an explicit action.

## 5. Movement, AI and collisions

- **Ships** are circles (radius ~20–22) moving along their heading. Speed eases towards a target (acceleration when thrusting, drag when coasting); turn rate scales with speed (`turnAtRest` keeps a little rudder when stopped).
- **Islands** are rounded rectangles described in the config. A signed-distance function (`roundedRectSdf`) gives both the penetration depth and the outward normal:
  - *Ship vs island*: push the ship out along the normal. The tangential part of the motion is kept, so ships **slide along the shore** instead of sticking.
  - *Projectile vs island*: the segment travelled this step is **sphere-traced** against the SDF, so fast shots cannot tunnel through corners.
- **Projectile vs ship**: segment–circle intersection on the swept path; the earliest contact (ship or island) wins. A projectile applies damage **once** (`alive = false` immediately) and is removed; it also expires by lifetime (splash) or leaves the arena.
- **Ship vs ship**: Chaser contact = explosion (damage to the player, no score); Shooter/player and enemy/enemy contacts are separated.
- **Chaser**: steers at the player with look-ahead avoidance (probe point in front; island normals and arena edges bend the desired heading). For the last stretch of a ram with a clear way it ignores shores.
- **Shooter**: approaches until `preferredRange`, slows down and keeps its bow on the player. The last 0.6 s of its reload (`SHOOTER_WINDUP_SEC`) is the aim: it only runs while the player is in `attackRange`, roughly ahead (`aimTolerance`) and in line of sight. The renderer shows it as a red line of pellets and a tightening reticle, so no shot comes without a warning.
- **Stuck enemies** (`navigation.ts`): local steering can come to rest behind an island. An enemy that makes no headway takes a detour along corner waypoints around the islands, computed once per arena, until its way is clear again.
- **Spawner**: first spawn after 1.5 s, then every *spawn time*. The first two spawns are Chaser then Shooter (both types guaranteed early), later ones are weighted. Positions are sampled near the arena rim, rejected if closer than 380 u to the player, overlapping an island or another ship; if no safe point exists the spawner retries next step. At most 8 enemies alive.
- **Scoring**: only `destroyEnemy(…, byPlayer = true)` increments the score, and only on the alive → destroyed transition, so wrecks can't be scored twice and rams never score.

## 6. Rendering and resources

- **The kiln** (`kiln/`, Rust → `src/clay/kiln.wasm`, 100 KB) models everything. A recipe (`src/clay/shape.ts`) lists soft shapes: balls, coils, slabs, hulls. The kiln joins them as signed distances, adds hand-made unevenness, and extracts a mesh (surface nets) with colour and contact shade on its vertices. It also bakes the seamless fingerprint tile and lit 2D reliefs for the interface. It has no dependencies and no `wasm-bindgen`: numbers in, buffers out.
- **`ClayKit`** (`renderer/clay/ClayKit.ts`) holds one instanced mesh per model. Up to three workers model them (`KilnPool`) while the menu is open. There is one kit, one renderer and one canvas for the whole visit, so nothing is modelled or compiled twice. Meshes are sharp at any density: resizing bakes nothing.
- **`loadGameAssets`** makes sure that every model of the coming match is ready, the islands of its arena included, and reports progress. After a failure *Try again* continues with the pieces that are missing.
- **`Studio`** is the set: a camera straight above with a long lens (24°), one warm lamp with a shadow map, a soft sky, and the sea, a grid whose vertex shader rolls out overlapping sheets. All props share **one material** (TSL, compiled to WGSL or GLSL): wrapped light, a print tile projected from above and from the side, marbling. `film.ts` adds shallow focus, flicker, gate weave, grade, vignette and grain.
- **WebGPU or WebGL 2**: `Studio.open` asks for a GPU adapter and falls back to WebGL 2 with the same scene. `renderer.updateFrame()` runs before every picture, because Three.js draws a scene pass only once per frame and a resize or a scene change can need two.
- **Quality** (`quality.ts`): three tiers chosen from pointer type and memory, plus `test` for software rendering. `clayHost.ts` watches the pace of a match and gives up pixels, never poses.
- **UI skins** (`ui/clay`): panels, buttons, icons and the title are pressed by the same kiln under the same lamp, and handed to CSS as `border-image` and background images. Prints and lumps repeat with the middle slice, so edges join. Without them the flat colours of `theme.css` remain.
- **Drawing is immediate**: every frame `BattleRenderer` puts all pieces again (`kit.begin()`, `piece.put(…)`, `kit.end()`). There is no scene graph to keep in step with the simulation. Signs, bars and numbers are pieces held above the table and corrected for perspective (`Studio.over`).
- **Stop-motion**: the picture runs on every display frame and ships move smoothly, because the player steers them. The clay itself is animated on twos: 12 times a second surfaces boil, prints shift, particles jump. `prefers-reduced-motion` removes boil, shake and flashes.
- **Damage stages**: ship models switch at > 66 %, > 33 %, > 0 % HP and to the charred wreck at 0. Stage 1 and above smokes, stage 2 burns. Wrecks sink for 1.6 s with no collisions.
- **Pooling**: particles (400 at most, 200 for foam) are pooled; every model has a fixed number of instances, so a match allocates no GPU memory. Models belong to the kit and stay for the next scene.
- **Teardown** (`GameSession.destroy`): remove ticker callback, window/document listeners, input listeners, audio loops, renderer objects; the host then disconnects the `ResizeObserver` and takes the canvas out of the page.
- **Game feel (`renderer/juice.ts`)**: presentation-only and driven by simulation events, so rules never change. A `Camera` adds a recoil kick opposite each player shot, damped *directional* shake (towards the impact), and a 70–90 ms hit-stop with a soft flash on kills and rams: ship poses and particles hold while the fixed-step simulation and the match clock keep running. Broadsides are simulated as one volley but rendered as a 50 ms ripple of muzzle flashes with lingering smoke; hulls recoil on firing. `FloatingText` lays out clay digits for damage numbers and a "+1" that flies to the score counter (the HUD counter pops when it lands). Chasers show a "!" once they commit to a ram; Shooters draw a reticle on the player that tightens as their shot readies. Wrecks bubble and shed planks while sinking. Everything respects `prefers-reduced-motion` (no kick, shake, hit-stop or flash).
- **Manual clock and presentation time**: under the test clock, `advance(ms)` ages particles and labels by the simulated time but settles the camera and holds the 12 fps beat, so screenshots stay deterministic. Presentation timers (the 2.4 s end banner before the result screen) also run on the session clock (`GameSession.after`), not on `setTimeout`, so tests are free of real-time races.

## 7. Input

`InputController` merges keyboard, mouse, gamepad and touch into one `InputState` per step. Two kinds of steering reach the simulation:

- **Rudder** (`forward`, `turnLeft`, `turnRight`): keyboard, and the stick and D-pad of a gamepad.
- **Course** (`steer`: heading and thrust): the direction stick on touch screens (`TouchHelm`). The ship turns to that course at its normal turn rate; a course is an order, never a teleport.

Details:

- Keyboard and mouse listeners are attached only while a match is running, and ignore events coming from form fields or dialogs. The menus stay fully keyboard-accessible, and `Space`/arrows never scroll or click buttons during play.
- `TouchHelm` is a pure state machine without DOM: one finger owns the stick until it lifts, with a dead zone of 18 %; from 45 % of the travel the ship also sails. Cannons use pointer capture, so every finger is tracked on its own. `touch-action: none` prevents browser gestures.
- Pausing disables input and clears everything held. `syncCovered()` tells the UI which controls hide a living ship, so they can fade.

**Which device is in use** is a different question from what the device can do. `inputMode.ts` (pure, tested) decides it from what really happens, and `inputDevice.ts` feeds it with one set of listeners and writes the answer to `<html data-input="touch | mouse | keyboard | gamepad">`:

- The stick and the cannons are on screen only in `touch` mode. A key, a gamepad button or a mouse hides them; the next finger brings them back at once.
- Media queries such as `(pointer: coarse)` only make the first guess. They are not trusted alone: touch laptops, virtual machines and phones with a gamepad all report them.
- `device.fingerFirst` and `device.touchable` are fixed for the visit: they set the size of the plates and keep islands clear of the controls, so a change of hands never moves the sea.
- `ui/padMenu.ts` lets a gamepad walk through menus and dialogs. Losing the gamepad that steers pauses the match, `keepAwake.ts` keeps the screen lit and `haptics.ts` knocks in the hand when the ship is hit.

## 8. Persistence (localStorage)

| Key | Content | Written by |
| --- | --- | --- |
| `pirate-battle:settings:v1` | session time, spawn time | Options |
| `pirate-battle:player:v1` | `playerId` (UUID), captain name | first visit / Options |
| `pirate-battle:audio:v1` | volumes, mute | Options |
| `pirate-battle:last-result:v1` | last completed `MatchRecord` + seed | `recordMatch` |
| `pirate-battle:outbox:v1` | pending submissions + recently saved ids | outbox |
| `pirate-battle:mock-db:v1` | the mock server's confirmed records | MSW handlers |
| `pirate-battle:network-lab:v1` | scenario + latency seed | Network Lab |
| `batalha-naval:locale:v1` | language | Language switcher |
| `sessionStorage: batalha-naval:screen:v1` | last non-combat screen (options/result) | navigation |

A refresh during combat lands on the menu (the match is abandoned and never recorded). A refresh on the result screen shows the same result again.

## 9. Ranking and Match History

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
- **Queries**: `createRankingQuery` / `createHistoryQuery` pass TanStack's `AbortSignal` to Axios, so changing page/filter/tab cancels the superseded request; `keepPreviousData` keeps the table on screen with an *updating* hint; `refetchOnMount: 'always'` refreshes a tab every time it is shown; pagination uses the *requested* page so fast clicks never get lost. Retries: twice for network/5xx, never for 4xx.
- **Mutation**: `createSubmitMatchMutation` invalidates both `['ranking']` and `['history']` on settle (any in-flight refetch is cancelled and restarted, so late responses can't overwrite fresh data). It retries once for transient failures with the same key.

### Outbox (`src/features/records`)

```mermaid
stateDiagram-v2
  [*] --> pending: recordMatch()
  pending --> syncing: due (immediately, backoff, Retry now, back online)
  syncing --> saved: 200/201 (duplicate or not)
  syncing --> pending: timeout / network / 5xx (backoff 3 s → 60 s)
  syncing --> failed: 4xx
  failed --> pending: Retry now
  saved --> [*]
```

- Failures are stored as codes (`timeout`, `unreachable`, `server`, …) and translated when shown, so they follow the language.
- Entries persist in localStorage; an entry found as `syncing` after a reload becomes `pending`.
- `OutboxSync` (mounted once at the app root) sends due entries one at a time — also during matches — so a pending record never blocks playing.
- The result screen and the menu show the status (*Saving…*, *Saved*, *Not saved yet — will retry automatically*, *Could not be saved*) with *Retry now*.
- **Idempotency end-to-end**: the server deduplicates by `matchId`; a resend after *timeout-after-save* returns the stored record, so the history and ranking contain it exactly once (E2E flow 12).

## 10. MSW

- One handler set (`src/mocks/handlers.ts`) serves dev, Playwright and the published build; the worker starts before the app is mounted (`main.ts`). If the service worker cannot start, the game still runs and the tabs show their error state.
- The mock DB persists confirmed records and is seeded with deterministic fixtures (Mulberry32). Scenarios (`src/mocks/scenarios.ts`) are read on every request from localStorage, so a refresh keeps the selected failure. `?scenario=` sets it once and then leaves the address. *Reset mock server* restores fixtures and the `success` scenario.

## 11. Testing strategy

- **Unit** (`bun test src`): rules, loop, navigation, arena and control plans, stage geometry, input, outbox, translations. Fast, deterministic, no browser.
- **E2E** (Playwright): real production build, real MSW worker, real inputs (keyboard, CDP multi-touch), real rendering. It builds into `dist-e2e/` and serves on port 4183, so a running `dist/` preview is never touched. The only instrumentation is `window.__PIRATE_BATTLE_TEST__` (enabled by `?testMode=1`): read state, freeze/advance the clock, read recent events. With `manualClock=1` matches start frozen at tick 0, so every run with the same seed is identical. The profiler alone adds `playerHp=N` (a gameplay-config value, test mode only) so its bot always plays the full three minutes. A small bot policy (`e2e/support/bot.ts`) plays full matches through the keyboard.
- **Full screen** (`e2e/13-fullscreen.spec.ts`): reads the painted pixels at the four edges and the boxes of all controls on seven screen shapes, before and after a turn of the device. One test injects a brown bar to prove that the check would notice it.
- **Visual regression**: menu, arena (seeded, frozen clock) and result, with reduced motion to freeze the boil; baselines are versioned per project.

## Balancing decisions

Balancing was tuned with the same bot policy running headless thousands of steps per second (seeded, no browser):

- These figures come from the classic 1280 × 720 arena and were not measured again for the other shapes.
- A naive bot that never dodges survives a median ~68 s of the default 120 s / 3 s setup and wins ~50 % of 120 s / 5 s matches — tense for an arcade round while leaving room for players who use broadsides and dodge.
- Chasers are fragile (2 bow hits) but costly if ignored (20 damage, no score); Shooters are sturdier (3 bow hits) and chip damage from range, which pushes players to keep moving and use the broadsides.
- Max 8 alive enemies keeps the arena readable even with 1 s spawns.

## Known limitations

- Ranking/history are client-side mocks by design (per brief); "other players" are fixtures.
- Audio starts after the first user gesture (browser policy).
- Headless CI without a GPU renders WebGPU in software (SwiftShader): correct but slow, so the E2E suite uses a frozen clock and generous timeouts; performance numbers come from the GPU profile, not from CI.
- A match keeps the arena of the screen it started on. After a turn or a large resize it is re-placed, not re-planned, so islands may then lie under the HUD or a control until the next match.
- A gamepad sails, fires and pauses, but does not move through menus and dialogs; these need a keyboard, mouse or finger.
- Collision shapes are simple: ships are circles, islands rounded rectangles. The beach is drawn up to 28 units inside its collider, so a hull that touches it lies over the shallows, but the tip of a bow can still cross the sand.
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) predates the clay renderer and has to be measured again on a machine with a GPU. The clay renderer has not been measured on phones or tried in Safari yet.

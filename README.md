# Pirate Battle — felt stop-motion naval shooter

A top-down naval shooter built with **React 19, TypeScript (strict), PixiJS 8, TanStack Query 5, Axios, MSW and Playwright**.
The provided pirate assets are staged like props on a felt table: matte wool shading, running-stitch seams, 12 fps "boil" and hand-placed jitter — while the simulation itself runs at a fixed 60 Hz.

> **Live demo:** _URL added after deployment_ · **Challenge brief:** [docs/CHALLENGE.md](docs/CHALLENGE.md) · **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md) · **Performance:** [docs/PERFORMANCE.md](docs/PERFORMANCE.md)

| Menu | Battle | Result |
| --- | --- | --- |
| ![Main menu](docs/screenshots/menu.png) | ![Battle](docs/screenshots/arena.png) | ![Result](docs/screenshots/result.png) |

## Highlights

- **Deterministic, headless simulation** (pure TypeScript, seeded PRNG, fixed 60 Hz step) — identical results on 60/120/144 Hz screens and in tests.
- **Imperative PixiJS renderer** owned outside React; React re-renders only when a displayed value changes (never per frame). Strict Mode safe, no leaks across matches ([profiled](docs/PERFORMANCE.md)).
- **Felt stop-motion art direction**: one cheap full-screen shader (texture-driven fibres + boil), cut-felt relief on props, stitched shallows, thread trails behind cannonballs, felt pom-pom smoke.
- **Resilient records**: idempotent submissions (`Idempotency-Key = matchId`), persistent outbox with backoff, manual retry, recovery after refresh, abort-signal driven queries.
- **MSW is the backend everywhere** (dev, Playwright, the published build) with 12 reproducible network scenarios selectable from an in-game **Network Lab**.
- **12 Playwright flows + 3 visual baselines**, desktop and mobile Chromium, real keyboard and multi-touch input, HTML report and traces.

## Quick start

Requirements: [Bun](https://bun.sh) ≥ 1.2 (Node.js ≥ 20 works too, see below).

```bash
bun install
```

```bash
bun run dev
```

Open http://localhost:5173. No environment variables or external services are needed: the ranking/history API is mocked by MSW in the browser.

Using npm instead: `npm install` then the same script names with `npm run …` (Bun is only the package manager/runner; the app is plain Vite).

### Scripts

| Command | What it does |
| --- | --- |
| `bun run dev` | Vite dev server with MSW |
| `bun run build` | Type-check + production build into `dist/` (MSW worker included) |
| `bun run preview` | Serve the production build on http://localhost:4173 |
| `bun run lint` | ESLint (TypeScript, React Hooks, TanStack Query rules) |
| `bun run typecheck` | `tsc --noEmit` in strict mode |
| `bun run test:unit` | Simulation unit tests (`bun test`) |
| `bun run test:e2e` | Playwright, desktop + mobile Chromium, against a fresh production build |
| `bun run test:e2e:report` | Open the last HTML report (traces are attached to failures) |
| `bun run profile` | 3-minute match + 5 memory cycles on the GPU; regenerates `docs/PERFORMANCE.md` |

First Playwright run: `bunx playwright install chromium`.

### Environment variables

None are required. `CI=1` only changes Playwright behaviour (forbids `.only`, adds one retry, 2 workers).

## How to play

| Action | Keyboard | Touch (landscape) |
| --- | --- | --- |
| Sail forward | `W` / `↑` | ⬆ (left cluster) |
| Turn to port / starboard | `A` / `D` (`←` / `→`) | ↶ / ↷ (left cluster) |
| Bow cannon (1 shot) | `Space` / `J` | centre button (right cluster) |
| Port broadside (3 parallel shots) | `Q` / `U` | left button (right cluster) |
| Starboard broadside (3 parallel shots) | `E` / `O` | right button (right cluster) |
| Pause / resume | `P` / `Esc` | ⏸ in the HUD |

- Steering and firing work at the same time (keys and multi-touch). Game keys are only captured while a match is running; menus, dialogs and form fields keep normal keyboard behaviour.
- Each enemy sunk by your cannons scores **1 point**. A **Chaser** that rams you explodes and damages you but **never scores**. **Shooters** close in and fire when you are within range (a red thread telegraphs the next shot).
- The match ends when the timer reaches zero or your hull does. Leaving or refreshing during combat abandons the match: it is **not** recorded.
- The game pauses automatically when the window loses focus, the tab is hidden, or a phone is turned to portrait. Resuming always needs a click/tap (or `P`/`Esc`), and nothing that happened while paused is simulated.
- Mobile is **landscape only**; in portrait the match pauses and asks you to rotate. Menus work in both orientations.

## Gameplay configuration

All gameplay numbers live in one typed object: [`src/game/config/gameplay.ts`](src/game/config/gameplay.ts). Systems read it; balancing never touches logic. Each match freezes a snapshot (`createMatchConfig`) when it starts, so option changes only apply to the next match.

| Area | Values (default) |
| --- | --- |
| Options (player) | Session time **60–180 s** (step 10, default 120) · Enemy spawn time **1–10 s** (step 0.5, default 3) |
| Player | 100 HP · 150 u/s · turn 2.4 rad/s (45 % at rest) · radius 22 |
| Bow cannon | 20 dmg · 560 u/s · 0.85 s life · 0.45 s cooldown |
| Broadsides | 3 × 15 dmg, 16 u apart · 480 u/s · 0.65 s life · 1.4 s cooldown per side |
| Chaser | 40 HP · 118 u/s · ram damage 20 (no score) |
| Shooter | 60 HP · 92 u/s · 8 dmg · 360 u/s · cooldown 2.1 s · fires within 360 u, keeps ~250 u |
| Spawning | first after 1.5 s, then every *spawn time* · opening order Chaser → Shooter, then 55 % / 45 % · ≥ 380 u from the player, clear of islands and ships · max 8 alive |

Options are validated on save (accessible inline errors), persisted in `localStorage`, and restored after refresh. See [ARCHITECTURE.md § Balancing](ARCHITECTURE.md#balancing-decisions) for how the numbers were tuned.

## Network Lab: simulating failures

Ranking and Match History talk to `/api/*` through Axios + TanStack Query. MSW answers those calls in **every** environment, including the deployed site, so failures are reproducible anywhere.

Select a scenario in **Main menu → Network Lab** (persisted across refreshes), or link straight to one with `?scenario=<id>`:

| Scenario id | Behaviour |
| --- | --- |
| `success` | Seeded fixtures (12 rival captains, 3 setups), multiple pages |
| `empty` | Empty lists |
| `slow` | Every response after 1.5 s |
| `out-of-order` | Seeded random latency 0.1–2 s (responses race) |
| `timeout` | Every request outlives the 6 s client timeout |
| `network-error` | Connection failure |
| `server-error` / `bad-request` | HTTP 500 / 400 |
| `ranking-fail` / `history-fail` | Only one of the two queries fails |
| `timeout-after-save` | The match **is stored**, but the response times out |
| `offline-on-submit` | Submitting fails; queries work |

**Reset mock server** restores the fixtures and the `success` scenario. **Clear pending records** empties the local outbox. The latency seed makes `out-of-order` runs repeatable.

### Reproducing each failure

1. **Loading, empty and error states** — choose `slow`, `empty` or `server-error`, open *Ranking* / *Match History*. Errors are announced (`role="alert"`) with *Try again*.
2. **Late responses never win** — choose `out-of-order`, open *Ranking* and click *Next* / *Previous* quickly: the table always settles on the last page you asked for (requests are aborted via `AbortSignal`, and pagination uses the requested page).
3. **Timeout after save, no duplicate** — choose `timeout-after-save`, play a short match (Options: 60 s / 1 s, let the enemies sink you). The result screen shows *Saving to the captain’s log…* then *Not saved yet — will retry automatically · The request timed out.* Switch back to `success`: the outbox resends the same `matchId` and the server returns the stored record (`200`, `duplicate: true`). *Match History* shows it **once**.
4. **Unavailable at match end, recovered later** — choose `offline-on-submit`, finish a match, refresh the page: the menu shows *1 match waiting to sync*. You can keep playing. Switch to `success` (or click *Retry now*) and the record appears in both tabs.
5. **Game unaffected** — with `network-error` the game, options and combat work normally; only the two tabs show errors.

## Tests

```bash
bun run test:unit
```

```bash
bun run test:e2e
```

- **Unit** (`src/**/__tests__`, 19 tests): determinism, movement, island sliding, arena bounds, weapon cooldowns, parallel broadsides, single-hit damage, scoring rules, Chaser/Shooter behaviour, spawn interval/distance, frame-rate independence, ranking tie-breaks, same-setup filtering, idempotent submissions and outbox transitions.
- **E2E** (`e2e/`): the 12 flows required by the brief, one file per flow (`01-options` … `12-resilience`), plus `visual.spec.ts` with versioned baselines (menu, arena, result) in `e2e/visual.spec.ts-snapshots/`. Every flow runs on **desktop-chromium** and **mobile-chromium** (Pixel 7 landscape, real multi-touch through CDP). Three device-specific checks run on one project only (keyboard-only navigation and the 60 s scripted keyboard match on desktop; multi-touch on mobile).
- Each test gets a fresh browser context (isolated storage and service worker). Gameplay tests open `/?testMode=1&manualClock=1&seed=N`: the seed fixes spawns and the clock only advances when the test asks, through `window.__PIRATE_BATTLE_TEST__` ([src/game/bridge/testApi.ts](src/game/bridge/testApi.ts)). That API can read state and advance time; it can never move ships, damage or spawn — tests press the real controls.
- Reports: `playwright-report/index.html` (HTML) and `test-results/**/trace.zip` for failures. Update baselines with `bunx playwright test visual --update-snapshots`.

## Performance

Measured on the production build with an integrated GPU (Intel Core i5-1335U, Intel Graphics RPL-U), 1600 × 900: **60 FPS average and p95 frame time 16.7 ms** over a full 3-minute match, the same under a stress burst with 8 enemies and 140 particles, and **zero frames over 20 ms**. Five start → play → leave cycles keep DOM nodes, listeners and canvases flat and retain ~17 KB of objects in total. Full report, environment and limitations: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Deploy

The output is a static site (`dist/`) including `mockServiceWorker.js`, so the mocks work on any static host after a hard refresh or a direct visit.

- **Vercel** (recommended): import the repository; [`vercel.json`](vercel.json) sets Bun install/build, `dist/` output, `no-cache` for the service worker and immutable caching for hashed assets.
- **Netlify / Cloudflare Pages**: build command `bun run build`, output `dist`; [`public/_headers`](public/_headers) carries the same caching rules.

## Project layout

```text
src/
  api/            Contracts, Axios instance, endpoints, TanStack Query hooks and client
  app/            App shell, screen state, player profile
  assets/         Typed manifest of textures and sounds (Vite-fingerprinted URLs)
  game/
    config/       GameplayConfig (single source of numbers) and player options
    simulation/   Pure TS: world step, collisions, AI, spawner, PRNG, fixed-step loop (+ tests)
    renderer/     PixiJS: BattleRenderer, felt filters, particles, stitch helpers, usePixiApp
    input/        Keyboard + touch → InputState, key bindings
    audio/        Web Audio engine (27 WAVs, buses, loops)
    bridge/       External store for React and the E2E test API
    GameSession.ts  One match: wires simulation, input, renderer, audio and HUD store
  features/       menu, options, game (HUD, pause, touch), result, leaderboard, records (outbox), network-lab
  mocks/          MSW handlers, persistent mock DB + fixtures, scenarios
  ui/             Theme tokens, felt texture, Button, Modal, icons, formatters
e2e/              Playwright flows, support helpers (bot, touch), visual baselines
scripts/          profile.ts (performance + memory evidence)
docs/             CHALLENGE.md, PERFORMANCE.md (+ raw JSON), screenshots
design/           felt-prototype: the standalone art-direction study that defined the look (not part of the build)
```

## Credits

Asset sources and licences are listed in [CREDITS.md](CREDITS.md).

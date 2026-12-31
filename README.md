# Arrr! A pirate shooter made of clay

A top-down naval shooter built with **Svelte 5, TypeScript (strict), Three.js (WebGPU), Rust/WebAssembly, TanStack Query 6, Axios, MSW and Playwright**.
Ships, islands, sea, HUD and buttons are modelling clay, modelled in the browser when the game loads and filmed like a stop-motion set: poses change 12 times a second, fingerprints move between takes, while the simulation runs at a fixed 60 Hz. The sea fills the whole screen in any aspect ratio, portrait or landscape.

> **Live demo:** _URL added after deployment_ · **Challenge brief:** [docs/CHALLENGE.md](docs/CHALLENGE.md) · **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md) · **Performance:** [docs/PERFORMANCE.md](docs/PERFORMANCE.md)

| Menu | Battle | Phone, portrait |
| --- | --- | --- |
| ![Main menu](docs/screenshots/menu.png) | ![Battle](docs/screenshots/arena.png) | ![Battle on a phone held upright](docs/screenshots/arena-mobile.png) |

## Highlights

- **An open sea, new every match**: 3600 × 3600 units with thirteen kinds of islands (atolls, cliffs, a jungle, a skull rock, a wreck, ruins, forts, ports, one volcano), generated from a seed. Every screen shows the same amount of it in its own shape, without bars or borders.
- **Islands you can shoot to pieces**: a ball flies over the beach and stops at the hill. Palms fall, huts collapse, rocks crack, hills get holes and in the end a gap to fire through; some hide coins or a chest. Ships touch the shore that is drawn, bays included.
- **A match that grows**: a dash that rams, coins and levels, ten upgrades you can see on the hull, crates, explosive barrels, a multiplier for sinkings in a row, three orders of the day, elites and a galleon. Feats and ranks stay between matches; power never does.
- **Deterministic, headless simulation** (pure TypeScript, seeded PRNG, fixed 60 Hz step): identical results on 60/120/144 Hz screens and in tests.
- **Real clay, not a filter**: a small Rust program compiled to WebAssembly (the *kiln*) models every piece as a 3D mesh with thumb dents and fingerprints, at two sizes: one for the table seen from above, one for the deck seen at the height of a pirate. A warm lamp with real shadows lights the table, and a film stage adds lens, grain and flicker. No picture of a ship or island is downloaded.
- **WebGPU first, WebGL 2 as fallback** from the same scene code. Pixels per frame go down by themselves on machines that cannot keep up.
- **Imperative renderer** owned outside Svelte; the UI updates only when a displayed value changes, never per frame.
- **Keyboard, mouse, gamepad and multi-touch**, with a direction stick on touch screens: point where you want to sail. The touch controls appear only while fingers play; a key, a gamepad or a mouse puts them away.
- **Four languages**: Portuguese, English, French and Spanish.
- **Resilient records**: idempotent submissions (`Idempotency-Key = matchId`), persistent outbox with backoff, manual retry, recovery after refresh, abort-signal driven queries.
- **MSW is the backend everywhere** (dev, Playwright, the published build) with 12 reproducible network scenarios selectable from an in-game **Network Lab**.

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
| `bun run lint` | ESLint for TypeScript and Svelte files (TypeScript, Svelte and TanStack Query rules) |
| `bun run typecheck` | `svelte-check`: strict types in TypeScript and Svelte files |
| `bun run test:unit` | Unit tests (`bun test src`) |
| `bun run test:e2e` | Playwright, desktop and mobile Chromium, against a fresh production build in `dist-e2e/` on port 4183 (never touches `dist/`) |
| `bun run test:e2e:report` | Open the last HTML report (traces are attached to failures) |
| `bun run profile` | 3-minute match + 5 memory cycles on the GPU; regenerates `docs/PERFORMANCE.md` (also builds into `dist-e2e/`) |

First Playwright run: `bunx playwright install chromium`.

### Environment variables

None are required. `CI=1` only changes Playwright behaviour (forbids `.only`, adds one retry). `E2E_PORT` moves the test server from port 4183.

## How to play

The menu offers two games on the same sea:

- **Adventure** (first button): a voyage with a crew and no clock. It ends when the ship is lost or when the captain ends it from the pause. Its score goes to a book of its own (`pirate-battle:voyages:v1`), never to the ranking.
- **Quick Battle**: the timed match of the brief, with the ranking and the match history. Its rules did not change with the adventure (`RULES_VERSION` is still 3).

### Adventure: pirates on deck

You are one pirate of a crew of four clay puppets (eight kinds: captain, brute, beanpole, old salt, cook, gunner, cabin girl, skeleton; three mates are drawn for each voyage). At the wheel you are the captain and everything in the table below applies, seen from above. Leave the wheel and the camera comes down behind the pirate.

| Action | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Walk / run | `W` `A` `S` `D` or arrows, as the camera sees it; `Shift` or `K` runs | Left stick; `B` or `L3` runs | Stick: walk; pulled all the way: run |
| Jump | `Space` | `A` | Jump button |
| Context button: take or leave the wheel or a gun, climb the ladder, patch a hole, fill or empty the bucket, drop or weigh the anchor, cross the plank, lower, board and leave the canoe, dig, pick up, put down and stow a chest, cross on a grappling line, cut one, swing from the mast, plunder and scuttle a prize | `F` (the plate on screen names it) | `X` | Tap the brass plate |
| Paddle the canoe | `W` `A` `S` `D`; `Shift` paddles hard | Left stick; `B` paddles hard | Stick |
| Strike with the cutlass (three in a row) | `J` or left button | `RT` / `RB` | Strike button |
| Block (at the right moment: parry); with Strike: shove | `L` or `Z` | `LT` | Block button |
| Dodge | `H` or `X` | `LB` | Dodge button |
| Pistol: one ball, then a long reload | `I` or `R` | `Y` | Pistol button |
| Grapnels at the ship alongside, or let her go (at the wheel) | `G` | D-pad down | The second brass plate |
| Let go of the swinging rope | `Space` | `A` | Jump button |
| Aim and fire a deck gun | Mouse or `Q` / `E`; `Space`, `J` or left button fires | Right stick; `RT` / `RB` | Stick aims, Fire button |
| Look around | Mouse (click to capture it, or right-drag), `Q` / `E` | Right stick | Drag the sea |
| Switch to another pirate | `Tab` or `C` | `Back` | Switch button |
| Camera on deck at the wheel | `V` | `R3` | Camera button |

- The deck carries whoever stands on it. A pirate that falls overboard swims; the ladder on the side leads back, and one left far behind is fished out and comes back out of a barrel.
- **Nobody is captain by nature**: when the wheel is free a mate takes it, and gives it back to whoever asks. Mates man the deck guns by themselves when an enemy is in their arc.
- **Holes and water**: every 22 points of damage open a hole in the hull (five at most). Water comes in through each open hole, stands on the deck, makes the ship slow and stiff, and **sinks her when the hold is full, whatever is left of her hull**. A plank and a hammer close a hole (2.4 s, and what is nailed on stays when you walk away); a bucket filled at the hatch and emptied over the rail takes water out. Emptied on deck, most of it runs back; emptied in a mate's face, the mate is soaked and hurries for a while. Left alone, the ship's carpenter patches a hole after a few seconds and the others bail.
- A gauge shows the water and the open holes; short notes teach each thing the first two times it happens.
- **Ashore**: at the capstan the anchor goes down and the ship stays put. Lying off a beach, a plank at the rail reaches the sand (over deep water it is a springboard). The canoe on her side is lowered, paddled and run up on any beach. A cross on the sand marks a buried chest: dig it out, carry it on your back (slowly, no running, short hops) and stow it at the hatch: 400 points and a treasure card. The fight buttons appear on glass only while an enemy on foot is near.
- **Cutlass and pistol**: each buried chest has two skeleton guards. Three cuts in a row, the third a heavy one that knocks back and stuns; a blade held up stops cuts from the front, and raised in the last quarter second it parries and stuns the attacker; Block and Strike together shove (off a deck, off a cliff, into the sea); a dodge is a short roll that nothing hits. The pistol takes a moment to level, hits hard at range and then needs four seconds of ramrod. A pirate with no health left is knocked out and comes back out of the barrel on deck after a few seconds, with nothing lost but the time; health comes back by itself when nobody has hit you for a while. Mates fight whoever comes onto their deck.
- **Boarding**: at the wheel, with an enemy ship close alongside, a second plate throws the grapnels. The lines haul the two hulls side by side and nobody sails or fires while they hold. Cross hand over hand on a line at the rail, or take the rope at the mast and swing: let go over her deck and you land on it, too early and you are in the sea, never and you swing home again. Her crew of two fights; once they are beaten her hatch gives up her hold (250 points and a treasure card) and then lets you scuttle her, which counts as a sinking. Chasers do the same to you: instead of blowing themselves up they sometimes throw their own lines and send a boarder over. Cut both lines at your rail and she drifts off.
- **From the deck everything runs smooth.** The puppets keep their held poses (twelve a second, that is the stop motion), but the ship, the sea, the other ships, the shots, the place of every pirate and the camera move on every frame. On a voyage the ship is heavy: the rudder goes from amidships to hard over in about a third of a second instead of at once. At the wheel with the camera on deck (`V`), the touch stick steers by left and right and sails by forward, because there is no chart under the thumb; from above it still points at a heading. A mate at the wheel picks a side to keep the enemy on and holds that course.

### Quick Battle and the wheel

| Action | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Sail and steer | `W` / `↑` sails, `A` / `D` (`←` / `→`) turns to port / starboard | | Left stick or D-pad, like the keys: up sails, left / right turns | Direction stick (left): the ship turns to where you point and sails; a short pull only turns |
| Bow cannon (1 shot) | `Space` / `J` | Left button | `A`, `X` or `RT` | Middle cannon button |
| Port broadside (3 parallel shots) | `Q` / `U` | Middle button | `LB` or `LT` | Left cannon button |
| Starboard broadside (3 parallel shots) | `E` / `O` | Right button | `RB` or `B` | Right cannon button |
| Dash (rams what it meets) | `Shift` / `K` | | `Y` | Button above the right cannon |
| Take a card | `1` `2` `3`, or arrows and `Enter` | Click | D-pad and `A` | Tap |
| Pause / resume | `P` / `Esc` | HUD button | `Start` | HUD button |

- Steering and firing work at the same time (keys and multi-touch). Game keys are only captured while a match is running; menus, dialogs and form fields keep normal keyboard behaviour.
- Sinking ships scores points: Chaser 15, Shooter 25, more for the others, and more again for elites. Sinkings in a row raise a **multiplier up to ×5**; it falls when the hull is hit or time runs out. A **Chaser** that rams you explodes, damages you and **never scores**.
- Ships leave **coins**. Enough of them bring a level and stop the sea while you take one of three cards. Chests hold a card too.
- **Chasers** charge in a straight line: let them hit a shore or another ship. **Shooters** and **sloops** show a line of pellets before they fire. **Mortars** mark where the bomb will fall: sail in close. **Forts** shoot but can be broken. The **galleon** comes once, announced.
- **Islands** are cover as far as they are tall: sand is not, hills, rocks, trees and houses are, until they are shot down. The shallows slow a hull.
- **Ports** mend a ship that slows down inside the red buoys. **Barrels** blow up everything around them. The **volcano** hurts everybody.
- The match ends when the timer reaches zero or your hull does. Leaving or refreshing during combat abandons the match: it is **not** recorded.
- The game pauses automatically when the window loses focus, the tab is hidden, or the device is turned. Resuming always needs an action (button, `P`/`Esc` or `Start`), and nothing that happened while paused is simulated.
- Phones and tablets play in **portrait and landscape**. After a turn the same match goes on with a window of the other shape on the same sea. Resizing a desktop window does not pause.
- Controls stay inside the safe area of the device (notch, rounded corners, home indicator); the sea and the ships run under it. On large desktop windows plates, menus and dialogs grow with the sea. A control fades while a ship is beneath it.

## Gameplay configuration

All gameplay numbers live in one typed object: [`src/game/config/gameplay.ts`](src/game/config/gameplay.ts). Systems read it; balancing never touches logic. Each match freezes a snapshot (`createMatchConfig`) when it starts, so option changes only apply to the next match.

| Area | Values (default) |
| --- | --- |
| Sea | 3600 × 3600 units, 13 to 15 islands of 13 kinds, 250 to 740 units wide, among them 2 forts, 2 ports and 1 volcano, from the seed ([`worldgen.ts`](src/game/config/worldgen.ts)); every screen shows 1280 × 720 units of area |
| Options (player) | Session time **60–180 s** (step 10, default 120) · Enemy spawn time **1–10 s** (step 0.5, default 3) |
| Player | 100 HP · 150 u/s · turn 2.4 rad/s (45 % at rest) · radius 22 |
| Bow cannon | 20 dmg · 560 u/s · 0.85 s life · 0.45 s cooldown |
| Broadsides | 3 × 15 dmg, 16 u apart · 480 u/s · 0.65 s life · 1.4 s cooldown per side |
| Dash | 2.2 × speed for 0.5 s · ram 60 dmg · 5 s cooldown |
| Chaser | 60 HP · 118 u/s · ram damage 28 (no score) |
| Shooter | 100 HP · 92 u/s · 14 dmg · 360 u/s · cooldown 2.1 s, the last 0.6 s of it aiming · fires within 360 u, keeps ~250 u |
| Spawning | first after 1.5 s, then a beat every *spawn time*, some of them rests · opening order Chaser → Shooter, then 55 % / 45 % · ≥ 380 u from the player, clear of islands and ships · max 2, 3, then 4 afloat besides the galleon |

Options are validated on save (accessible inline errors), persisted in `localStorage`, and restored after refresh. See [ARCHITECTURE.md § Balancing](ARCHITECTURE.md#balancing-decisions) for how the numbers were tuned.

## Network Lab: simulating failures

Ranking and Match History talk to `/api/*` through Axios + TanStack Query. MSW answers those calls in **every** environment, including the deployed site, so failures are reproducible anywhere.

Select a scenario in **Main menu → Network Lab** (persisted across refreshes), or link straight to one with `?scenario=<id>` (applied once, then removed from the address):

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

## The kiln (Rust)

`src/clay/kiln.wasm` is committed, so Rust is only needed to change it: install the `wasm32-unknown-unknown` target and run `kiln/build.sh`, which tests, builds and copies it. `bun scripts/icons.ts` models the app icons again, and `bun scripts/opening.ts` films the opening screen again (needs ffmpeg with an AV1 encoder).

Two address parameters help to compare: `?quality=high|medium|low` and `?renderer=webgl`.

## Tests

```bash
bun run test:unit
```

```bash
bun run test:e2e
```

- **Unit** (`src/**/__tests__`, more than 600 tests): simulation rules and frame-rate independence, enemy courses around the islands, whole matches played by bots, the generated sea, control layouts for many screen shapes, input (keyboard, mouse, gamepad, direction stick), the camera, the clay models, the islands (what is drawn is what is hit), sounds, ranking order and record checks, outbox transitions, translations and colour contrast.
- **E2E** (`e2e/`): the 12 flows required by the brief, one file per flow (`01-options` … `12-resilience`).
  - `13-fullscreen.spec.ts` proves that the game fills the screen at 280 × 653, 360 × 640, 390 × 844, 480 × 320, 640 × 360, 844 × 390, 820 × 1180, 900 × 900, 1920 × 1080 and 2100 × 900. The canvas covers the viewport, the painted pixels at all four edges are sea, HUD and controls are on screen without overlapping, and turning the device in a match keeps all of that. It also covers a notch, window resizing, the menu and the result screen in the four languages, and that no canvas is shown before it is drawn.
  - `15-clay.spec.ts` plays with WebGPU and with the WebGL 2 fallback and reads the picture: the ship is drawn where the simulation says it is.
  - `16-progress.spec.ts` dashes, levels up, takes cards, pauses over them and finds the match in the captain’s log.
  - `17-islands.spec.ts` shoots at islands: over the beach, against the rock, through a palm and a wreck, and compares the picture before and after.
  - `24-opening.spec.ts` covers the opening screen: painted before any script, progress, slow and failed downloads, a backend that never starts, four languages, every screen shape.
  - `18-crew.spec.ts` plays the adventure with keys and with fingers: leave and take the wheel, walk, run, jump, fall overboard and climb back, aim and fire a deck gun, switch pirate, end the voyage.
  - `20-smooth.spec.ts` measures the deck camera frame by frame, at sixty frames a second and with uneven frames (16, 33, 50 ms): sailing, turning, a hit, leaving the wheel, walking, running and switching pirate; and in a second strip the newer things: a hull hauled in by grapnels, a dodge, a shove, the swing, the line, the plank, the canoe and a ship that runs aground under the lens. Neither the lens nor the deck and the pirate as the lens sees them may jump. On a phone it also steers the ship from the deck with the stick.
  - `21-shore.spec.ts` anchors off a beach, walks the plank, digs a chest out, carries it back and stows it; then lowers the canoe, paddles to the sand and back.
  - `22-fight.spec.ts` lands among the guards of a chest: pistol, cutlass, block and dodge, with keys and with the buttons on the glass.
  - `23-board.spec.ts` throws grapnels from the wheel, crosses on the line, clears the deck, plunders and scuttles; swings over from the mast; and cuts the lines of a chaser that boards.
  - `19-hull.spec.ts` opens holes, watches the crew mend and bail, patches a hole and carries a bucket by hand, and lets the hold fill until the ship sinks.
  - `visual.spec.ts` compares menu, arena and result with the baselines in `e2e/visual.spec.ts-snapshots/`.
- Three projects: **desktop-chromium** (1280 × 720, every file), **mobile-chromium** (Pixel 7 in landscape, real multi-touch through CDP) and **mobile-portrait** (Pixel 7 upright: movement, combat, pause, touch, islands, visuals). A few device-specific checks run on one kind of project only.
- Each test gets a fresh browser context (isolated storage and service worker). Gameplay tests open `/?testMode=1&manualClock=1&seed=N`: the seed fixes spawns and the clock only advances when the test asks, through `window.__PIRATE_BATTLE_TEST__` ([src/game/bridge/testApi.ts](src/game/bridge/testApi.ts)). That API reads state and advances time, and the pirates are always driven through the real controls. Four hooks set a scene that would otherwise take minutes of sailing: `strike` (a hit on the hull out of nowhere), `layOff` (the ship lies off the beach of a buried chest), `meet` (a ship to board lies alongside) and `film` (plays frames and reports what the lens saw).
- Reports: `playwright-report/index.html` (HTML) and `test-results/**/trace.zip` for failures. Update baselines with `bunx playwright test visual --update-snapshots`, and look at every image before keeping it.

## Performance

[docs/PERFORMANCE.md](docs/PERFORMANCE.md) holds the last measurement: 60 FPS on an integrated GPU at 1600 × 900. **It was taken with an earlier 2D renderer**, so it is not evidence for the current version. Run `bun run profile` on a machine with a GPU to renew it.

What the adventure costs, counted by the renderer itself at medium quality in software rendering (triangles / draw calls, two seconds into a match): a quick battle on a 390 × 844 phone 248 k / 32 (223 k / 29 before the wheel and the deck guns were modelled on the ships); an adventure at the wheel 344 k / 55; on deck at 1280 × 720 about 430 k / 60. One step of the rules takes 0.013 ms in a quick battle, as before, and 0.019 ms on a voyage with four pirates.

## Deploy

The output is a static site (`dist/`) including `mockServiceWorker.js`, so the mocks work on any static host after a hard refresh or a direct visit.

- **Vercel** (recommended): import the repository; [`vercel.json`](vercel.json) sets Bun install/build, `dist/` output, `no-cache` for the service worker and immutable caching for hashed assets.
- **Netlify / Cloudflare Pages**: build command `bun run build`, output `dist`; [`public/_headers`](public/_headers) carries the same caching rules.

## Project layout

```text
src/
  main.ts         Models the clay skins of the menu behind the opening screen (index.html), mounts the app, starts MSW beside it
  api/            Contracts, Axios instance, endpoints, TanStack Query options and client
  app/            App shell, screen state (runes), player profile
  assets/         Typed manifest of the sounds (Vite-fingerprinted URLs)
  game/
    config/       Gameplay numbers, player options, sea generator, views, control layout, captain’s log
    simulation/   Pure TS: world step, collisions, AI, navigation, director, powers, PRNG, fixed-step loop
      crew/       The adventure: actors, deck plans, posts, mates, holes and water
    renderer/     Three.js: host, BattleRenderer and what it conducts (fleet, scenery, compass…), camera
      clay/       Studio (lamp, camera, sea), film stage, materials, models and the kit that holds them
                  (builds.ts, sculpt.ts, cast.ts, folk.ts, pirates.ts: the measures, the bench, the eight pirates and the islanders)
                  (puppet.ts, crewView.ts and folk.ts beside it: the armature, the animators and the deck camera)
    assets/       Models the clay of a match, with progress and retry
    input/        Keyboard, mouse, gamepad and direction stick → InputState
    audio/        Web Audio engine (WAVs, buses, loops)
    bridge/       Store for the UI and the E2E test API
    GameSession.ts  One match: wires simulation, input, renderer, audio and HUD store
  features/       menu, options, game (HUD, pause, touch), result, leaderboard, records (outbox), network-lab
  i18n/           Translations (pt, en, fr, es) and the language store
  mocks/          MSW handlers, persistent mock DB + fixtures, scenarios
  clay/           The only caller of the kiln: recipes for models, loading the WebAssembly
  ui/             Theme tokens, Button, Modal, icons, formatters
    clay/         Panels, buttons, icons and title as lit clay
kiln/             Rust crate: shapes → meshes, fingerprints, reliefs for the interface
e2e/              Playwright flows, support helpers (bot, touch, screen), visual baselines
scripts/          profile.ts (performance + memory evidence), icons.ts (app icons), opening.ts (opening screen)
docs/             CHALLENGE.md, PERFORMANCE.md (+ raw JSON), screenshots
design/           felt-prototype: an early art-direction study (not part of the build)
```

## Credits

Asset sources and licences are listed in [CREDITS.md](CREDITS.md).

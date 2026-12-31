# Architecture

This document explains how Arrr! is put together and why. The guiding rule: **the game runs in plain TypeScript, Three.js draws it, Svelte frames it** — each layer only talks to the next through narrow, explicit interfaces.

```mermaid
flowchart LR
  subgraph Browser
    Input["InputController\nkeyboard, mouse, gamepad, stick → InputState"] --> Session
    Plan["planWorld(seed)\nthe sea of the match"] --> Config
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

## 2. Any screen: one sea, a window on it, and the controls

The sea of a match is 3600 × 3600 units and comes from the seed alone, so it is the same on a phone and on a wide monitor. The screen is only a window on it. That window has to reach all four edges, and nothing important may hide under a thumb or a notch.

1. **`layoutControls(view)`** is the only source of HUD and touch-control geometry. It returns the safe rectangle, the areas of the HUD groups, stick and cannons, and their sizes. `controlVars()` hands the sizes to the stylesheets as `--ctl-*` variables, so CSS and renderer can never disagree. All safe-area insets go through the `--safe-*` variables of `theme.css`. Below 320 px (folded phones) the controls shrink under their usual minimums. On large windows without touch `uiScale()` lets plates, menus and dialogs grow up to 1.8 times, along with the sea; the stylesheets use it as `zoom: var(--ui)`.
2. **`planView(screen)`** (`config/arena.ts`) gives every screen the same **area** of sea (1280 × 720 units) in its own shape, so nobody sees more by owning another device. `placeView()` (`renderer/stage.ts`) turns it into the rectangle of the field that the canvas shows.
3. **`FollowCamera`** is bolted to the ship: the hull stays still on the screen and the sea passes under it. Only the look ahead of the bow swings round slowly. Near the limit of the sea, which a clay rope marks, the view is held back.
4. **The compass** (`renderer/compass.ts`) lays clay signs along the edge of the view for what lies outside it: ports, chests, forts, the galleon, enemies close by. It keeps out of the rectangles of the HUD and the controls.

**Turning the device** changes the window, never the match: same scale, same sea, upright picture. While fingers steer, the match pauses with the reason `orientation`, because the player has to find the controls again. Resizing a desktop window only re-places the view. Field, scene and course of the direction stick share one set of axes, so pointing right always sails right.

The menu shows a small sea of its own behind the panel, planned for the shape of the screen by `planArena(view)`.

## 3. Svelte and Three.js

- **One studio, one scene at a time**: `mountClay(host, setup, onError)` (`renderer/clayHost.ts`) opens the shared `Studio` once, puts its canvas into the host and wires a `ResizeObserver`. It returns the teardown function, which is exactly what an `$effect` expects.
- **Safe teardown**: opening the studio is async. If the component is gone before it settles, `setup` never runs. Teardown takes the canvas out of the page and keeps the studio for the next scene; a lost graphics device disposes of it and the next scene opens a new one.
- **Sizing and density**: the canvas always has the size of its host, the full viewport. It is added to the page only after its first picture is drawn, because an undrawn canvas is black, and only after its shaders are compiled. Its resolution follows `devicePixelRatio`, capped by the quality tier (at most 2, and 3 million pixels), so large dense screens lose sharpness before they lose frames. A resize draws at once instead of showing an empty frame, and the clear colour is the colour of the sea.
- **No per-frame UI updates**: the simulation pushes to `Store<HudState>` only when a displayed value changes (score, whole seconds, HP, weapon ready, phase, covered controls). The reload rings are CSS animations keyed by a "fire serial".
- **Screen state** lives in one runes class (`app/appState.svelte.ts`); translations in another (`i18n/index.svelte.ts`).
- **Menus** use the same renderer at 12 fps as a living backdrop, and model the islands of the next sea meanwhile (`game/nextSea.ts`), so they are normally ready before the player presses *Play*.

## 4. Simulation loop

- `stepWorld(world, input)` advances exactly **1/60 s**. It is pure: given the same seed, config and inputs it produces the same world (unit-tested).
- `FixedStepLoop` converts display frame deltas into whole steps (accumulator, frame delta clamped to 100 ms, max 6 steps per frame to avoid a spiral of death). The leftover fraction `alpha` lets the renderer interpolate poses, so 120/144 Hz screens are smooth while rules stay identical.
- Time is counted in **integer ticks** (`elapsedMs = tick × 1000/60`); spawns use a `nextSpawnTick` so intervals never drift.
- Step order: snapshot previous poses → player cooldowns, steering, movement, firing → enemy AI, movement → remove finished wrecks → ship contacts (Chaser ram, separation) → projectiles (swept hits) → spawner → tick++ → warnings → end conditions.
- **End of match** (time or HP) stops the rules: projectiles are cleared, `stepWorld` becomes a no-op, input is disabled. Only the last wrecks still go under (`stepWrecks`), behind the end banner. Ships still afloat get their previous pose set to the current one, or the interpolation would keep moving them.
- **Pause** is not a rule: `GameSession` stops stepping, disables input (held keys are released), resets the accumulator on pause *and* resume, and drops the ticker to 12 fps. Nothing that happened while paused can leak into the next step. Pausing triggers: `P`/`Esc`, `Start` on a gamepad, the HUD button, `window.blur`, `visibilitychange → hidden`, and a turn of the device. Resuming always requires an explicit action.

## 5. Movement, AI and collisions

- **Ships** are circles (radius ~20–22) moving along their heading. Speed eases towards a target (acceleration when thrusting, drag when coasting); turn rate scales with speed (`turnAtRest` keeps a little rudder when stopped).
- **Islands** have a free outline with bays, capes and lagoons (see 5c). Everybody reads the same grid of distances to the shore:
  - *Ship vs island*: a hull is a circle in the water plus its two ends (`bow`, `stern`). Over the shallows it loses way (`aground` is told once, with sand, a scrape and a knock); at the shore both ends are pushed out along the normal, half as a move and half as a turn, so ships **slide along the shore** and never stick.
  - *Projectile vs island*: a ball has a height along its flight and is stopped by what is taller there, not by the shore.
- **Projectile vs ship**: segment–circle intersection on the swept path; the earliest contact (ship or island) wins. A projectile applies damage **once** (`alive = false` immediately) and is removed; it also expires by lifetime (splash) or leaves the arena.
- **Ship vs ship**: Chaser contact = explosion (damage to the player, no score); Shooter/player and enemy/enemy contacts are separated.
- **Chaser**: steers at the player with look-ahead avoidance (probe point in front; shore normals and arena edges bend the desired heading). For the last stretch of a ram with a clear way it ignores shores.
- **Shooter**: approaches until `preferredRange`, slows down and keeps its bow on the player. The last 0.6 s of its reload (`SHOOTER_WINDUP_SEC`) is the aim: it only runs while the player is in `attackRange`, roughly ahead (`aimTolerance`) and nothing taller than the flight of the ball stands between (`clearShot`): it fires across a beach, not through a hill. The renderer shows it as a red line of pellets and a tightening reticle, so no shot comes without a warning.
- **Stuck enemies** (`navigation.ts`): local steering can come to rest behind an island. An enemy that makes no headway takes a detour along the chart of the water, computed once per arena, until its way is clear again.
- **Spawner**: first spawn after 1.5 s, then a beat every *spawn time*; the director decides how many ships a beat brings (`cycle`: one, or none, two at a peak). The first two are Chaser then Shooter, later ones are weighted. Positions are sampled near the arena rim, rejected if closer than 380 u to the player, overlapping an island or another ship; if no safe point exists the spawner retries next step. At most 2, 3 and then 4 ships are afloat (`spawn.afloat`), the galleon on top; a full sea sends the next one an interval after a sinking.
- **Scoring**: only `destroyEnemy(…, byPlayer = true)` adds points, and only on the alive → destroyed transition, so wrecks can't be scored twice and rams never score. See 5b for the values and the chain.

## 5b. Open sea, powers and progress

`RULES_VERSION = 3` in `config/gameplay.ts`: 1 was one point per enemy, 2 brought points, chain and powers, 3 fewer and heavier ships and islands with heights. Everything below is pure, seeded and tested; the renderer, the HUD and the sounds only listen to its events.

- **A sea larger than the screen** (`config/worldgen.ts`, `planWorld(seed)`): 3600 × 3600 units, the same for every screen, made from the seed alone. It holds 13 to 15 islands: two **forts** (shoot, can be broken), two **ports** (mend a slow ship in the harbour, limited stock), one **volcano** (erupts on a timer, bombs hurt everybody), seven scenic ones, no two of a kind, and up to three sandbanks. `WORLD_GEN.channel` of water lies between any two shores. Bays may be concave, so a flood of the chart proves for each sea that no water is closed off; a generation that fails is thrown away. `planArena(view)` stays for the menu backdrop and the classic arena.
- **View and camera** (`config/arena.ts`): `planView(screen)` gives every screen the same area of sea in its own shape, `frameCamera(arena, view, ship)` the point the view belongs at (a little ahead of the bow, held back at the limit). Enemies appear on a ring that no usual view reaches (`inAnyFairView`).
- **Courses** (`navigation.ts`): a 24-unit chart of the water and a flood from the player's cell, kept per arena; `nextWaypoint` walks it downhill and keeps the farthest point with a clear straight run. Enemies read it every 12 steps, taking turns.
- **Step order**: previous poses → player (reload, dash, steering, movement, firing) → enemies (AI, movement, a charging Chaser that runs aground) → wrecks → contacts (ram, Chaser, separation) → forts, ports, volcanoes → projectiles → bombs → barrels → fires → pickups → timed powers → carpenter → chain → director → tick++ → warnings → end, or the cards.
- **Choosing a card** is a phase of the world (`'choosing'`): `stepWorld` only reads `InputState.choose`, nothing moves and `tick` stands still, so reading costs no match time and the clock of the ranking stays honest. The first `xp.choiceLockSteps` steps ignore the answer, so a held cannon key never picks blind.
- **Modules**: `ships.ts` (hulls, steering, movement), `enemies.ts` (the five kinds), `combat.ts` (damage, sinking, blasts), `sites.ts` (forts, ports, volcanoes, bombs, barrels), `landform.ts`, `terrain.ts` and `breakage.ts` (the islands, see 5c), `pickups.ts` (coins, crates, chests, timed powers), `progress.ts` (levels, cards, the ship a build makes), `scoring.ts` (points, chain, orders of the day), `director.ts` (beats, peaks and breathers, elites, the galleon, mercy crates, the leash), `summary.ts` (what a finished match was) and `config/progression.ts` (the captain's log kept between matches).
- **Bots and reports**: `simulation/__tests__/bots.ts` plays whole matches through `InputState`; `scripts/balance.ts` prints their numbers, `scripts/perf-probe.ts` the cost of a step, `scripts/map-preview.ts` draws the sea of a seed.

## 5c. Islands: one description, three readers

An island is a pile of clay **sheets** with **things** standing on it, described once per kind in `config/islandKinds.ts` (crescent, atoll, twins, cliffs, jungle, skull, wreck, ruins, arches, port, fort, volcano, cay; `mesa` is a bare block for tests). Box, kind and seed are all there is to know about it.

```mermaid
flowchart LR
  Kinds["islandKinds.ts\nsheets + things of a kind"] --> Form["landform.ts · formOf(island)\ngrids of 8 units: shore distance, height, clay"]
  Form --> Rules["collision.ts · navigation.ts · terrain.ts\nships, shots, courses, walking"]
  Form --> Tiles["clay/islands.ts · tileModel()\nsame grids → kiln → mesh"]
  Shots["breakage.ts\ncraters, stages"] --> Rules
  Shots --> Tiles
```

- **What is seen is what is hit**: the kiln shapes its sheets from the grids the rules read. `renderer/__tests__/islands.test.ts` bakes every kind, looks at the clay from above and compares height and outline point by point, holes included.
- **Flight of a ball** (`shotHeight`): it leaves at 21 units, stays nearly level and drops at the end; a tower fires from higher up. `shotMeetsLand` walks the segment of a step over the heights and the things, so a ball passes over shallows, beach and low sand and stops at a hill, a trunk, a wall. `clearShot` asks the same question ahead of time; shooters, sloops, the galleon and forts hold their fire by it. Mortar bombs come from above and fly over everything.
- **Damage** (`breakage.ts`): a hit on the ground digs a bowl (`dig`), several at one place open a gap that shots then use. Holes end above the water: **the outline never changes**, so the chart of the water stays valid for the whole match. Things have hit points and stages (whole → cracked → rubble); palms, trees and towers fall away from the shot. Rubble and fallen trunks stop nobody. Some things hide coins, a crate or a chest, which are washed out to where a ship can take them (`plundered`). Enemies break things as well; the loot lies there for the player.
- **Picture of the damage**: things are instanced models, one per stage, so breaking costs nothing. The ground is cut into tiles of about 290 units that join without a seam; a shot tile goes back to the worker pool while the old one stays on the table, and is exchanged when it is ready. The changed tiles belong to the match and are given back at its end.

### Ground API

Pure, deterministic, and always after damage. All in `src/game/simulation/terrain.ts`; `world.land` holds the islands of the match. Heights are units above the water, the same as the `y` of the scene.

| Function | Answer |
| --- | --- |
| `groundHeight(world, x, y)` | height of the ground, `DEEP` (−30) in open water |
| `groundKind(world, x, y)` | `'deep' \| 'shallows' \| 'beach' \| 'ground' \| 'rock' \| 'blocked'`; blocked: a solid thing stands there |
| `groundAt(world, x, y)` | both, and the number of the island (−1 at sea) |
| `solidAt(world, x, y, room?)` | the solid `Thing` there, or null; `room` is the radius of the body that asks |
| `solidsNear(world, x, y, room)` | all solid things within `room` |
| `toThing(thing, x, y)` | distance to the solid part of a thing, negative inside (round ones and long ones) |
| `thingTop(thing)`, `isRubble(thing)` | its height now, and whether it still stands |
| `landAt(world, x, y)` | the island whose land or shallows cover the spot |
| `landingsOf(land, apart?)` | places on the waterline where a boat can land, with the direction inland |
| `STEP_UP` | the highest step a walker is meant to take; the way inland from every landing keeps to it |

Every island of the 60 seas that were checked has at least one landing. An answer costs about half a microsecond. `land.version` counts changes, for whoever keeps something derived from the ground. For shores alone `collision.ts` has `shoreDistance` and `shoreNormal`.

## 5d. Adventure: a crew on the same sea

`config.mode === 'adventure'` (`createVoyageConfig`) gives the world a `crew`; in a quick battle `world.crew` is `null` and none of this runs. Everything is in `src/game/simulation/crew/`, pure and deterministic like the rest of the rules.

- **Actors** (`types.ts`, `actors.ts`): every pirate is an `Actor` with an id, a kind, a mode (`post | walk | air | swim | climb | barrel`) and a place in a frame: the deck of a ship (x to the bow, z to starboard, y up) or the sea. Each step every actor gets a `PirateInput` (move, run, jump, use, act, aim): the player's from the devices, a mate's from its own head. Nothing else moves a pirate, so a later online game only has to carry those inputs.
- **Deck** (`deck.ts`): a `DeckPlan` per hull: floor heights, rail, pillars (masts, the wheel), posts (wheel, deck guns, ladder, plank) and berths. `floorAt`, `toRail`, `toSea` and `toDeck` are the ground API of a ship; on land the pirates use the ground API of the islands (§5c).
- **Posts** (`posts.ts`): `usable(world, crew, actor)` answers what the one context button would do here: take or leave the wheel or a gun, climb the ladder, patch, scoop or throw. The input of the ship is the input of **whoever holds the wheel** (`stepCrewMinds` returns it); a free wheel sails nowhere.
- **Mates** (`mates.ts`): a mind picks a goal (the wheel when it is free, a gun when an enemy is in its arc, a hole, the hatch, the rail, or a stroll), walks there and presses the same context button. It gives the wheel back to the player's pirate.
- **A heavy ship** (`world.rudder`): on a voyage `steerPlayer` moves the rudder towards the wheel at `crew.rudderRate` per second; a quick battle answers at once, as before. A mate at the wheel (`sail` in `mates.ts`) keeps the enemy on one chosen side (`Manned.orbit`), on a course that changes continuously with the distance, steers in proportion to its error, leaves small errors alone and keeps well clear of islands.
- **Ashore** (`shore.ts`, `crew.shore`, on in every voyage; `enabled: false` takes it out): the anchor at the capstan (`Manned.anchored`, a hull that cannot gather way), the plank (`plankOf`: from a rail post to the sand when the ship lies close enough, otherwise a springboard), the canoe (`Crew.boat`: lowered, rowed with the walk input, beached by its draft) and the chests (`Crew.loot`: buried, dug, carried as `Actor.haul`, stowed at the hatch for score and an owed treasure card). A pirate between ship and shore is in `mode: 'cross'` with a `Crossing`.
- **Fight** (`fight.ts`, `crew.fight`): every actor has `hp` and a `team` (0 is ours; the guards of the chests are team 1; the crew of a boarded ship has her id). `stepFight` runs before the body moves and may rewrite the input: a three-cut chain with the hit on a fixed frame, a guard with a parry window, a shove, a dodge with no hit on it, a pistol with draw, recoil and reload, stun and knock-back. `beat` sends one of ours away to come back through the barrel and removes anybody else for a bounty. `fightThink` is the mind of guards and boarders (approach, pause, cut, sometimes guard, a leash to their post) and takes over a mate while an enemy is on its deck.
- **Boarding** (`board.ts`, `crew.board`): `InputState.grapple` from whoever holds the wheel makes a `Link` to the nearest enemy with a deck plan; `Ship.held` takes her out of her AI and out of ship collisions while `stepLinks` hauls her alongside and `weighed` stops ours. Her deck is manned lazily (`Manned` + two boarders) the moment lines join her. `ropeNear` / `startRope` and `swingNear` / `startSwing` are crossings of kind `'rope'` and `'swing'` (`swingAt` is the arc; the jump input lets go). `cleared` → `plunder` → `scuttle` at her hatch. A chaser that reaches us calls `boardsInstead` before it would blow itself up; cut lines or a dead ship `release` the link, and decks of ships that are gone are dropped.
- **Hull** (`hull.ts`): `strainHull` is called by `damagePlayer`: every `holeEvery` points open a hole at the next of eight fixed places. `stepHull` lets water in (`leak` per open hole per second) and reports a full hold, which sinks the ship (`cause: 'flood'`). `weighed` is the hull the helm steers while there is water in her; `wading` slows the pirates. Patching, scooping and throwing are `Task`s that root the actor; walking drops them.
- **Events**: `{ type: 'pirate', what, actor, kind, x, y, height, mine }` for everything a pirate does (jump, land, thud, overboard, splash, climb, post, hole, hammer, patched, scoop, throw, pour, soaked…), and `helm` when the wheel changes hands. Sounds, haptics, banners and the animator read these.
- **Ends**: a voyage ends `'destroyed'` or `'retired'` (the captain ends it from the pause). `recordMatch` ignores it; `recordVoyage` writes `pirate-battle:voyages:v1`.

### Puppets and the deck camera

- **The cast** is five files in `renderer/clay`. `builds.ts` holds the `Build` of each kind (proportions, colours, gait) and the numbers of the joints (`GIVE`, `ANKLE`, `PALM`): the one place where a body is measured. `sculpt.ts` is the bench every puppet is made on: skull with brow ridge, cheeks, nose, ears and four mouths; sleeve and arm; trouser, shaft and boot; open hand and fist; cap, stripes, bones. `cast.ts` sculpts the eight pirates, what hangs from them (coat tail, scarf, beard, pigtail, the rag of a boarder, the jaw of the skeleton) and the parrot. `folk.ts` sculpts who lives ashore on the same bench (fisher, granny, girl, harbour carpenter). `pirates.ts` is only the list the kit bakes (`FIGURES`), with the deck props (wheel, swivel gun, bucket, hammer, hole, patch).
- **Lumps, not one skin.** A puppet is pressed together from separate lumps, as a clay one is: every colour that has an edge (braid, buttons, teeth, pupils, a moustache, a dot on a dress) is its own lump with its own fine cell, because the kiln carries colour on vertices and a big lump would smear it. Stripes, a tattoo and patches are painted (`paint`): the kiln cuts the mesh where the edge of the stroke runs, so they end in a line at any grain. Big masses stay coarse. `Model.part(cell, lump, spacing, floor)` starts a lump; `floor` lets the lighter copy go coarser than its thinnest piece would allow.
- **Joints.** An arm (`arm_<kind>`) or a leg (`leg_<kind>`, boot included) is one roll of clay, baked hanging straight, with a ball at the top that turns in the shoulder or the hip. The vertex shader bends it (`Pieces` with `bends`, `clayMaterial({ bends: true })`): everything below a joint turns about it by a quaternion, the clay within `GIVE × thickness` of the joint blends between the two, swells a little on the way and gets creases on the inside of the fold. An arm has one joint, a leg two (knee and ankle), so no joint can open, whatever the pose. `bentAt` in `puppet.ts` is the same sum on the CPU; the tests measure joints with it. Sleeve, cuff, trouser leg and boot top lie over each seam on purpose. Bones only turn at their knobs (`GIVE.bone`).
- **Hands** are rigid pieces: an open one with three fingers and a thumb, and a fist. A hand with something in it is the fist, turned by `frame()` so that the handle (`Extras.holdL` / `holdR`: the blade of a cutlass, the shaft of a paddle, a spoke of the wheel) runs through it `PALM × hand` below the wrist. A grip out of reach is reached for; the hand never leaves the arm.
- **Faces** are replacement faces: `head_<kind>0…3`, one whole head per mouth. Head 0 is baked with the rest; the three with open mouths wait (`waits`) and are baked after the load, and until then head 0 stands in. Eyes are beads with a pupil of their own lump, lids half shells that come down over them, brows strips that slant.
- **Three copies.** The two puppets nearest the lens (the player's always) are drawn with the near pieces. The others get the lighter copy of every piece (`Extras.coarse`, `ClayKit.farFigure`): the same recipe at a coarser grain, without what only reads close by, with eyes painted on. The next four within 80 units keep the fine face on the lighter body (`Extras.face`). Over the table (`Extras.far`) the small pieces are left out as before.
- **Islanders** (`renderer/folk.ts`) are puppets on the same armature. The rules know only a spot on the ground and whether a ball has come down beside it; the rest (a stroll out and back, rests, what each does with its hands, hiding) is read from the number of the picture, so nothing about them is stored. Their walk uses the gait of the crew, so feet do not slide. How finely one is drawn depends on `Table.lensTo`. Their fine copies are baked after the load (`waits`) and the lighter ones stand in until then. The carpenters of a harbour, and the one an upgrade puts on the ship, are drawn there too.
- **Who is who.** Our crew wear their own colours. A boarder has a black rag over the nose (`rag_<kind>`) and a cold cast over everything; a skeleton that guards a chest looks out of its skull with two embers (`Extras.foe`).
- `renderer/puppet.ts` is the armature: a `Pose` (hips, lean, twist, hands and feet as targets, mouth, lids, brow) is turned into placed pieces with two-bone IK (`skeletonOf`), and `drawPuppet` puts them down. `strip(keys, t)` reads key poses; `mixPose` blends.
- `renderer/crewView.ts` is the animator: it picks a clip per actor from its mode and task, **holds each picture for a twelfth of a second** (the rules and the camera run at 60 Hz, only the pose is stepped), adds anticipation, overshoot, a swinging hat and blinks, and lets hands hold what they use (`gripL` / `gripR`). It also owns the deck camera: behind the pirate, turned by the player, in front of masts, under the sails, never under the planks, and tall enough on a higher deck to see over its edge. `Studio.low` blends between the table camera and this one.
- **Smooth under a lens on deck.** Over the table a ship is set down by hand between two pictures: `Fleet` gives it a tremble per pose, the other ships and the shots only move on filmed frames, and a hard hit holds the picture. None of that survives a camera that stands on the planks and moves on every frame, so when `CrewView.low > 0` the fleet runs smooth: no tremble, swell and sway from a clock instead of the pose counter, heel and squeeze eased, every ship and shot placed on every frame, no hit stop (the rules never wait for it), and the knock of the camera eased and smaller. A push by a shore or a hull that moves a ship farther than she can sail in a frame is paid back to the picture over a moment (`ShipView.slip`). The camera reads the ship from `Fleet.lie`, the very numbers she is drawn with, so lens and deck cannot disagree by a frame. Its own corrections are eased the same way: the distance behind a mast (which starts to shrink as the mast nears the line of sight), the height asked by planks, sails and higher decks, the turn that follows a walking pirate, and a glide instead of a cut whenever the pirate is somewhere else at once (another pirate taken, a post, a rescue). `GameSession.film(deltas)` and `BattleRenderer.probe()` are the test hooks that play frames of given lengths and report what the lens saw. The same holds off the deck: a pirate that the rules set down somewhere else in one step (a seat in the canoe, a post, hold of a rope, another deck) is drawn there at once by `CrewView.spot` and then shown as a quick move by a `Glide` per puppet, which the lens shares, so neither is ever cut; the distance behind the pirate and the height the rules ask for each go through two eases, and `overDeck` (what the lens has to look over: a rail, the capstan, a higher deck) answers by degrees. On a voyage a wreck loses its way quickly instead of at once (`destroyEnemy`, `stepWrecks`), because a ship that stops dead in one step is a jump for a lens on a deck near by; a quick battle keeps its rule.
- Far pirates: seen from over the table every puppet is drawn with the lighter copies of its body, head, hat and limbs (`ClayKit.farFigure`) and without hands, eyes, lids and brows (`Extras.far`). The pieces, their names, the `Build` of each kind and the armature stay in `builds.ts`, `cast.ts`, `pirates.ts` and `puppet.ts` alone, so new models change no animation.
- **What keeps it honest** (`renderer/__tests__/puppet.test.ts`, `renderer/clay/__tests__/cast.test.ts`): the bent limb has its joints where the armature says, a sole lies flat on the planks whatever the knee does, no joint tears or pinches from straight to folded right over, a fist closes on its handle along the way the handle runs, every lump of every puppet is a closed skin, no piece floats, limbs are as long as the armature, and a puppet stays within its triangles (48 000 near the lens, 12 500 for the lighter copy).
- In the deck view `BattleRenderer.shows()` drops small things that are far away or outside the lens, so the picture from deck height costs about what the table costs.

## 6. Rendering and resources

- **The kiln** (`kiln/`, Rust → `src/clay/kiln.wasm`, 148 KB) models everything. A recipe (`src/clay/shape.ts`) lists soft shapes: balls, coils, bent coils, slabs, tapered blocks, hulls. A shape is added, carved out or laid on as a stain; `cut` and `paint` are the same two with a sharp edge (a line drawn with a tool, the stripe of a shirt; paint is laid on last, by cutting the mesh along the stroke). The kiln joins them as signed distances, adds hand-made unevenness, and extracts a mesh (surface nets) with colour and contact shade on its vertices. It also bakes two seamless skin tiles (the wide one for the table seen from above, and one at the size of a thumb for whatever a puppet stands next to) and lit 2D reliefs for the interface. It has no dependencies and no `wasm-bindgen`: numbers in, buffers out.
- **`ClayKit`** (`renderer/clay/ClayKit.ts`) holds one instanced mesh per model. Up to three workers model them (`KilnPool`) while the menu is open. There is one kit, one renderer and one canvas for the whole visit, so nothing is modelled or compiled twice. Meshes are sharp at any density: resizing bakes nothing.
- **`loadGameAssets`** makes sure that every model of the coming match is ready, the islands of its arena included, and reports progress. After a failure *Try again* continues with the pieces that are missing.
- **`Studio`** is the set: a camera straight above with a long lens (24°), one warm lamp with a shadow map, a soft sky, and the sea, a grid whose vertex shader rolls out overlapping sheets. All props share **one material** (TSL, compiled to WGSL or GLSL): wrapped light, a print tile projected from above and from the side, marbling. Seen from the height of the table that tile is the wide one, exactly as before; as the lens comes down to the deck (`NEAR_SKIN`, by depth in view) the same material goes over to the thumb tile, laid on from three sides (`THUMB_PRINT` = 12.5 units a tile: whorls, thumb dents, tool marks and pores at the size of a pirate's hand), so planks, guns, rail, sand and rocks are clay next to a puppet too. Puppets use the thumb tile alone, with veins of a second colour, specks, a sheen that is not even, and light that enters the edges a little. `film.ts` adds shallow focus, flicker, gate weave, grade, vignette and grain.
- **WebGPU or WebGL 2**: `Studio.open` asks for a GPU adapter and falls back to WebGL 2 with the same scene. `renderer.updateFrame()` runs before every picture, because Three.js draws a scene pass only once per frame and a resize or a scene change can need two.
- **Quality** (`quality.ts`): three tiers chosen from pointer type and memory, plus `test` for software rendering. `clayHost.ts` watches the pace of a match and gives up pixels, never poses.
- **UI skins** (`ui/clay`): panels, buttons, icons and the title are pressed by the same kiln under the same lamp, and handed to CSS as `border-image` and background images. Prints and lumps repeat with the middle slice, so edges join. Without them the flat colours of `theme.css` remain.
- **Who draws what**: `BattleRenderer` is only the conductor. `table.ts` is the handle on the kit for one picture; `fleet.ts` draws ships, their fittings (every upgrade is visible on the hull) and their aims; `scenery.ts` islands, forts, ports and the volcano; `afloat.ts` barrels, coins, crates and bombs; `wildlife.ts` gulls, fish and what drifts by; `compass.ts` the signs at the edge; `feedback.ts` turns events into particles, numbers and shake.
- **Islands** (`clay/islands.ts` the ground, `clay/landmarks.ts` what stands on it, `things.ts` how it stands, falls and lies): see 5c. The kit keeps the last 34 grounds; a match waits only for those within 1100 units of the start, the others are modelled while it runs. The models are made to be seen from the side and close by, too.
- **Drawing is immediate**: every frame `BattleRenderer` puts all pieces again (`kit.begin()`, `piece.put(…)`, `kit.end()`). There is no scene graph to keep in step with the simulation. Signs, bars and numbers are pieces held above the table and corrected for perspective (`Studio.over`).
- **Stop-motion**: the picture runs on every display frame and ships move smoothly, because the player steers them. The clay itself is animated on twos: 12 times a second surfaces boil, prints shift, particles jump. `prefers-reduced-motion` removes boil, shake and flashes.
- **Damage stages**: ship models switch at > 66 %, > 33 %, > 0 % HP and to the charred wreck at 0. Stage 1 and above smokes, stage 2 burns. Wrecks sink for 1.6 s with no collisions.
- **Pooling**: particles (400 at most, 200 for foam) are pooled; every model has a fixed number of instances, so a match allocates GPU memory only for island tiles that shots have changed. Models belong to the kit and stay for the next scene.
- **Teardown** (`GameSession.destroy`): remove ticker callback, window/document listeners, input listeners, audio loops, renderer objects; the host then disconnects the `ResizeObserver` and takes the canvas out of the page.
- **Game feel (`renderer/juice.ts`)**: presentation-only and driven by simulation events, so rules never change. A `Camera` adds a recoil kick opposite each player shot, damped *directional* shake (towards the impact), and a 70–90 ms hit-stop with a soft flash on kills and rams: ship poses and particles hold while the fixed-step simulation and the match clock keep running. Broadsides are simulated as one volley but rendered as a 50 ms ripple of muzzle flashes with lingering smoke; hulls recoil on firing. `FloatingText` lays out clay digits for damage numbers and the points that fly to the score counter (the HUD counter pops when it lands). Chasers show a "!" once they commit to a ram; Shooters draw a reticle on the player that tightens as their shot readies. Wrecks bubble and shed planks while sinking. Everything respects `prefers-reduced-motion` (no kick, shake, hit-stop or flash).
- **Manual clock and presentation time**: under the test clock, `advance(ms)` ages particles and labels by the simulated time but settles the camera and holds the 12 fps beat, so screenshots stay deterministic. Presentation timers (the 2.4 s end banner before the result screen) also run on the session clock (`GameSession.after`), not on `setTimeout`, so tests are free of real-time races.

## 6b. Opening the page

The player sees something from the first response on, and is always told what is going on.

1. **Opening screen** (`index.html`): the captain of the game at his wheel, with the parrot and a ship of the fleet behind him. `bun scripts/opening.ts` films it with the real renderer (`direct` and `pose` of the test API play the scene, twelve pictures a second) and presses the sign, the board, the coins and the button in the kiln, so run it again when the captain or the clay changes. Markup, styles and script are inside the page, with a blur of the picture; the still (`tall` or `wide`, by the shape of the screen) comes next and the film after it. The film is skipped with reduced motion, save-data or a slow line. The browser plays it by itself, so it goes on while the clay is pressed. The first half of the coins counts the files that have arrived, the second half the pieces of clay. Its words follow the same language rules as `src/i18n`.
2. **Nothing holds it back** (`vite-splash.ts`): the build turns the stylesheet into a preload that takes effect on arrival, and announces the kiln and the fonts early. `app/splash.ts` makes the menu wait for the stylesheet.
3. **The menu is a small download**: Three.js with the renderer (`features/menu/menuScene.ts`), the match (`Battle.svelte`) and MSW are files of their own. They travel while the clay of the menu is pressed.
4. **One reveal**: the menu is mounted under the opening screen, which leaves with the first picture of the sea, or 1.5 s later without it.
5. **When it goes wrong**: a script or stylesheet that does not arrive, or a start that fails, shows a message and *Try again*. Twelve seconds without a step forward say that the connection is slow.
6. **Coming back** (`vite-offline.ts`): the worker asks the network for the page and opens its stored copy after three seconds without an answer. Sounds and the rest are stored only after the menu is open (`FILL`).

`e2e/24-opening.spec.ts` covers each of these.

## 7. Input

`InputController` merges keyboard, mouse, gamepad and touch into one `InputState` per step. Two kinds of steering reach the simulation:

- **Rudder** (`forward`, `turnLeft`, `turnRight`): keyboard, and the stick and D-pad of a gamepad.
- **Course** (`steer`: heading and thrust): the direction stick on touch screens (`TouchHelm`). The ship turns to that course at its normal turn rate; a course is an order, never a teleport.

Details:

- Keyboard and mouse listeners are attached only while a match is running, and ignore events coming from form fields or dialogs. The menus stay fully keyboard-accessible, and `Space`/arrows never scroll or click buttons during play.
- `TouchHelm` is a pure state machine without DOM: one finger owns the stick until it lifts, with a dead zone of 18 %; from 45 % of the travel the ship also sails. Cannons use pointer capture, so every finger is tracked on its own. `touch-action: none` prevents browser gestures.
- **A pirate on foot** (adventure): `readCrew()` reads the second set of bindings (`CREW_KEYS`, `CREW_PAD` in `bindings.ts`) and `GameSession` turns stick and keys into a walk direction as the camera sees it. At the wheel the bindings of the ship apply unchanged; `F` / `X` / the brass plate is the one context button everywhere. The mouse turns the camera once it is captured (a click) or while the right button is held; on glass a drag on the sea does it. `CrewHud.svelte` shows what the context button does with the key of the device in use.
- The dash (`ability`) is the one extra action: `Shift` or `K`, `Y` on a gamepad, and a button above the right cannon on touch screens.
- **Cards**: while `HudState.choice` is set, `ChoiceDialog` is open. It keeps `keydown` to itself but lets `keyup` pass, so a ship that was sailing goes on sailing when the cards leave. Buttons that also fire (`Space`, `A`) are ignored for the first 0.9 s, and a gamepad button that took a card must be let go before it fires again.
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
| `pirate-battle:last-result:v1` | last completed `MatchRecord`, its facts and what was new in it | `recordMatch` |
| `pirate-battle:voyages:v1` | adventures: count, best score, longest, the last one | `recordVoyage` |
| `pirate-battle:captain-log:v1` | feats, rank, best score per setup | `recordMatch` |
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

### Rules version and checks

- A record carries `rulesVersion`, `seed` and `stats` (what was sunk, cards, orders…). Records without a version count as 1. The ranking compares only matches with the same setup **and** the same rules; older ones stay in the player's own history, marked *Old rules*.
- The score is worked out on the device, so the server can only refuse what cannot be true (`mocks/checkRecord.ts`, HTTP 422): unknown rules, options or durations outside their limits, a score above `scoreCeiling(config)`, or above `scoreBound(stats)`, the most those facts can have earned.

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

- One handler set (`src/mocks/handlers.ts`) serves dev, Playwright and the published build; the worker starts beside the app (`main.ts`), and only requests wait for it (`api/backend.ts`, ten seconds at most). If it cannot start, or its install hangs, the game still runs and the tabs show their error state; a finished match stays in the outbox. After a forced refresh the page asks the worker to take over (`CLAIM`), so MSW does not load the page a second time.
- The mock DB persists confirmed records and is seeded with deterministic fixtures (Mulberry32). Scenarios (`src/mocks/scenarios.ts`) are read on every request from localStorage, so a refresh keeps the selected failure. `?scenario=` sets it once and then leaves the address. *Reset mock server* restores fixtures and the `success` scenario.

## 11. Testing strategy

- **Unit** (`bun test src`): rules, whole matches played by bots, sea generation, loop, navigation, control plans, camera, sounds, record checks, input, outbox, translations, and the puppets (joints, grips, closed skins, nothing floating, triangles: see 5d). Fast, deterministic, no browser. The kiln has its own (`cargo test` in `kiln/`, run by `kiln/build.sh`): closed meshes, seams of sheets and of both skin tiles, the bent coil and the tapered block, cut and paint.
- **E2E** (Playwright): real production build, real MSW worker, real inputs (keyboard, CDP multi-touch), real rendering. It builds into `dist-e2e/` and serves on port 4183, so a running `dist/` preview is never touched. The only instrumentation is `window.__PIRATE_BATTLE_TEST__` (enabled by `?testMode=1`): read state, freeze/advance the clock, read recent events. With `manualClock=1` matches start frozen at tick 0, so every run with the same seed is identical. The profiler alone adds `playerHp=N` (a gameplay-config value, test mode only) so its bot always plays the full three minutes. A small bot policy (`e2e/support/bot.ts`) plays full matches through the keyboard.
- **Adventure** (`e2e/18-crew.spec.ts`, `e2e/19-hull.spec.ts`, helpers in `e2e/support/crew.ts`): the same real inputs on the three projects. The test API adds the crew to the snapshot (actors, wheel, guns, hull, camera), `?mates=N` to sail with fewer mates, `frameCrew` for the photographer, `strike(n)`, a hit on the hull at a known moment, and `film(deltas)`, which plays frames of the given lengths as the ticker would and returns what the lens saw in each (`e2e/20-smooth.spec.ts`).
- **Full screen** (`e2e/13-fullscreen.spec.ts`): reads the painted pixels at the four edges and the boxes of all controls on ten screen shapes, before and after a turn of the device. One test injects a brown bar to prove that the check would notice it.
- **Visual regression**: menu, arena (seeded, frozen clock) and result, with reduced motion to freeze the boil; baselines are versioned per project.

## Balancing decisions

Balancing was tuned with bots that play whole matches headless, thousands of steps per second (`bun scripts/balance.ts`): a novice that never dodges, a middling captain and a skilled one.

- At the default 120 s / 3 s the skilled bot usually reaches the bell, the middling one about half the time, the novice seldom; nobody sinks in the first 20 s.
- The multiplier (up to ×5) rewards sinking ships in a row and falls when the hull is hit, so points come from sailing well, not from time.
- Upgrades last for one match and the captain's log never makes a ship stronger: every match of the ranking starts equal.
- Few ships that matter: at the default setting about 19 arrive in 120 s (36 before version 3) and at most four are afloat besides the galleon. They have more hull and heavier guns and are worth more points and coins, so scores, levels (six) and cards (six or seven) of a match stay where they were. A longer spawn time still means visibly fewer ships.
- Bots are not people: these numbers are a starting point, to be corrected by watching players.

## Known limitations

- A boarded ship can be plundered and scuttled, not sailed away: there is one helm in the rules and it is ours. Only sloops (shooters) and chasers have deck plans to board; the galleon, mortars and forts do not.
- Guards and boarders walk straight at their target; they do not find a way round a rock or up a stair. Mates do not go ashore or cross to another deck by themselves.
- The grappled ship and her crew are simple: two boarders, no guns manned, and one comes over at a time.
- Crewmates are played by the computer; there is no networking code. Every actor already takes its own input per step.

- Ranking/history are client-side mocks by design (per brief); "other players" are fixtures.
- Audio starts after the first user gesture (browser policy).
- Headless CI without a GPU renders WebGPU in software (SwiftShader): correct but slow, so the E2E suite uses a frozen clock and generous timeouts; performance numbers come from the GPU profile, not from CI.
- The rhythm of the cards (six or seven in a 120 s match) was judged with bots only.
- Ships are circles for shots and for each other; only against the shore do bow and stern count. A long hull that turns on the spot beside a beach can still show a hand's width of keel over the sand.
- Land never disappears: holes go down to walking height, not below the water.
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) predates the clay renderer and has to be measured again on a machine with a GPU. The clay renderer has not been measured on phones or tried in Safari yet.

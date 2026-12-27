import type { Clay } from '../config/islandKinds';
import type { PirateKind } from '../simulation/crew/types';
import type { GameEvent, World } from '../simulation/types';
import type { PlayOptions } from './AudioEngine';

/** One sound of a cue. `after` is in seconds. */
export interface Cue extends PlayOptions {
  name: string | readonly string[];
}

const CANNONS = ['cannon_fire_1', 'cannon_fire_2', 'cannon_fire_3'] as const;
const WOOD = ['ship_wood_hit_1', 'ship_wood_hit_2'] as const;
const DROPS = ['cannonball_water_hit_1', 'cannonball_water_hit_2'] as const;
const BLASTS = ['ship_explosion_1', 'ship_explosion_2'] as const;

/** What a ball sounds like in each clay. */
const STRUCK: Record<Clay, Cue> = {
  sand: { name: 'cannonball_water_hit_2', pitch: 0.55, volume: 0.4 },
  turf: { name: 'ship_collision', pitch: 0.6, volume: 0.4 },
  rock: { name: 'ship_collision', pitch: 1.1, volume: 0.45 },
  stone: { name: 'ship_collision', pitch: 1.3, volume: 0.45 },
  wood: { name: WOOD, pitch: 1.2, volume: 0.5 },
  leaf: { name: 'ship_wood_hit_2', pitch: 1.7, volume: 0.35 },
  cloth: { name: 'ship_wood_hit_2', pitch: 1.4, volume: 0.35 },
};

/** How high each of the cast speaks: the same throat, played faster or slower. */
const VOICE: Record<PirateKind, number> = { captain: 0.85, brute: 0.6, beanpole: 1.2, oldsalt: 1.05, cook: 0.75, gunner: 0.9, kid: 1.7, skeleton: 1.4 };

/** The sea is fourteen screens large: what happens far from the ship is faint, then silent. */
const NEAR = 480;
const SILENT = 1300;
/** Coins picked up within this time of each other climb the scale. */
const COIN_STREAK_SEC = 1;
const HAMMER_SEC = 0.5;

/**
 * Turns the events of the rules into sounds. The pack has few files, so pitch tells apart what would
 * otherwise be the same bang. Holds only what a sound needs to remember; it never plays anything itself.
 */
export class BattleSounds {
  /** Level of the sea under the battle: it sinks when the galleon is announced and rises in a lull. */
  sea = 0.7;
  private coins = 0;
  private lastCoinSec = -Infinity;
  private hammerSec = Infinity;

  constructor(private readonly world: World) {}

  /** Once per step, with the events of that step. */
  cues(events: readonly GameEvent[]): Cue[] {
    const now = this.world.tick / 60;
    const out: Cue[] = [];
    const climbs = events.some((e) => e.type === 'combo' && e.multiplier > 1);
    for (const e of events) out.push(...this.cue(e, now, climbs));
    if (now >= this.hammerSec) {
      this.hammerSec = now + HAMMER_SEC;
      out.push({ name: 'ship_wood_hit_1', pitch: 1.4, volume: 0.25 });
    }
    return out;
  }

  private at(e: { x: number; y: number }, cue: Cue): Cue[] {
    const { player } = this.world;
    const far = Math.hypot(e.x - player.x, e.y - player.y);
    const near = Math.min(1, Math.max(0, (SILENT - far) / (SILENT - NEAR)));
    return near < 0.05 ? [] : [{ ...cue, volume: (cue.volume ?? 1) * near }];
  }

  /** The crew: wood under their boots, water over their heads, and what they say about it. Each kind has its own pitch. */
  private pirate(e: Extract<GameEvent, { type: 'pirate' }>): Cue[] {
    const voice = VOICE[e.kind];
    const loud = e.mine ? 1 : 0.6;
    switch (e.what) {
      case 'jump':
        return this.at(e, { name: 'grunt_jump', pitch: voice, volume: 0.35 * loud });
      case 'land':
        return this.at(e, { name: 'step_wood', pitch: 0.8, volume: 0.5 * loud });
      case 'thud':
        return [...this.at(e, { name: 'ship_collision', pitch: 1.5, volume: 0.4 * loud }), ...this.at(e, { name: 'grunt_land', pitch: voice, volume: 0.5 * loud, after: 0.04 })];
      case 'overboard':
        return this.at(e, { name: 'yelp', pitch: voice, volume: 0.45 * loud });
      case 'splash':
        return this.at(e, { name: DROPS, pitch: 1.3, volume: 0.6 * loud });
      case 'climb':
        return this.at(e, { name: 'step_wet', pitch: 0.9, volume: 0.5 * loud });
      case 'aboard':
        return this.at(e, { name: 'grunt_land', pitch: voice * 1.1, volume: 0.35 * loud });
      case 'post':
        return this.at(e, { name: 'hum', pitch: voice, volume: 0.3 * loud });
      case 'fished':
        return this.at(e, { name: DROPS, pitch: 1.7, volume: 0.4 });
      case 'back':
        return [...this.at(e, { name: 'pop', volume: 0.6 * loud }), ...this.at(e, { name: 'cheer', pitch: voice, volume: 0.4 * loud, after: 0.08 })];
      case 'swap':
        return [{ name: 'hum', pitch: voice, volume: 0.4 }];
      case 'hole':
        return [{ name: 'crack', volume: 0.8 }, { name: 'ship_wood_hit_2', pitch: 0.7, volume: 0.6, after: 0.05 }];
      case 'hammer':
        return this.at(e, { name: 'hammer', pitch: 0.92 + (e.actor % 3) * 0.06, volume: 0.5 * loud });
      case 'patched':
        return [...this.at(e, { name: 'hammer', pitch: 0.8, volume: 0.6 * loud }), ...this.at(e, { name: 'cheer', pitch: voice, volume: 0.35 * loud, after: 0.1 })];
      case 'scoop':
        return this.at(e, { name: 'slosh', volume: 0.45 * loud });
      case 'throw':
        return [...this.at(e, { name: 'grunt_jump', pitch: voice * 0.9, volume: 0.3 * loud }), ...this.at(e, { name: 'whoosh', volume: 0.5 * loud, after: 0.12 }), ...this.at(e, { name: DROPS, pitch: 1.5, volume: 0.35 * loud, after: 0.42 })];
      case 'pour':
        return this.at(e, { name: 'slosh', pitch: 0.8, volume: 0.5 * loud });
      case 'anchor':
        return [...this.at(e, { name: 'hammer', pitch: 0.6, volume: 0.5 * loud }), ...this.at(e, { name: DROPS, pitch: 0.8, volume: 0.7 * loud, after: 0.25 })];
      case 'weigh':
        return [...this.at(e, { name: 'hammer', pitch: 0.6, volume: 0.5 * loud }), ...this.at(e, { name: 'hammer', pitch: 0.7, volume: 0.45 * loud, after: 0.3 }), ...this.at(e, { name: 'slosh', pitch: 0.7, volume: 0.5 * loud, after: 0.5 })];
      case 'plank':
        return this.at(e, { name: 'step_wood', pitch: 0.7, volume: 0.6 * loud });
      case 'dive':
        return this.at(e, { name: 'yelp', pitch: voice * 1.2, volume: 0.4 * loud });
      case 'launch':
        return this.at(e, { name: DROPS, pitch: 1.1, volume: 0.6 * loud });
      case 'embark':
        return this.at(e, { name: 'step_wood', pitch: 1.2, volume: 0.45 * loud });
      case 'ashore':
        return this.at(e, { name: 'step_sand', pitch: 0.8, volume: 0.5 * loud });
      case 'beached':
        return this.at(e, { name: 'step_sand', pitch: 0.55, volume: 0.8 * loud });
      case 'stroke':
        return this.at(e, { name: 'slosh', pitch: 1.25 + (e.actor % 2) * 0.1, volume: 0.3 * loud });
      case 'dig':
        return this.at(e, { name: 'step_sand', pitch: 0.7 + ((e.x + e.y) % 3) * 0.08, volume: 0.55 * loud });
      case 'found':
        return [...this.at(e, { name: 'hammer', pitch: 0.75, volume: 0.5 * loud }), ...this.at(e, { name: 'cheer', pitch: voice, volume: 0.45 * loud, after: 0.12 })];
      case 'lift':
        return this.at(e, { name: 'grunt_jump', pitch: voice * 0.8, volume: 0.45 * loud });
      case 'drop':
        return this.at(e, { name: 'step_wood', pitch: 0.6, volume: 0.6 * loud });
      case 'stowed':
        return [...this.at(e, { name: 'step_wood', pitch: 0.6, volume: 0.6 }), { name: 'cheer', pitch: voice, volume: 0.5, after: 0.1 }, { name: 'cheer', pitch: voice * 1.2, volume: 0.35, after: 0.22 }];
      case 'slash':
        return this.at(e, { name: 'whoosh', pitch: 1.5 + (e.actor % 3) * 0.1, volume: 0.4 * loud });
      case 'hit':
        return [...this.at(e, { name: 'pop', pitch: 0.7, volume: 0.6 * loud }), ...this.at(e, { name: 'yelp', pitch: voice, volume: 0.4 * loud, after: 0.03 })];
      case 'block':
        return this.at(e, { name: 'hammer', pitch: 1.7, volume: 0.55 * loud });
      case 'parry':
        return [...this.at(e, { name: 'hammer', pitch: 2.1, volume: 0.7 }), ...this.at(e, { name: 'hammer', pitch: 2.6, volume: 0.4, after: 0.07 })];
      case 'break':
        return [...this.at(e, { name: 'crack', pitch: 1.5, volume: 0.45 * loud }), ...this.at(e, { name: 'grunt_land', pitch: voice, volume: 0.4 * loud, after: 0.05 })];
      case 'shove':
        return this.at(e, { name: 'grunt_jump', pitch: voice * 0.85, volume: 0.45 * loud });
      case 'dodge':
        return this.at(e, { name: 'whoosh', pitch: 1.9, volume: 0.3 * loud });
      case 'aim':
        return this.at(e, { name: 'hammer', pitch: 2.4, volume: 0.3 * loud });
      case 'shot':
        return [...this.at(e, { name: 'crack', pitch: 1.8, volume: 0.9 * loud }), ...this.at(e, { name: 'pop', pitch: 0.5, volume: 0.7 * loud })];
      case 'loaded':
        return this.at(e, { name: 'hammer', pitch: 1.9, volume: 0.35 * loud });
      case 'down':
        return [...this.at(e, { name: 'yelp', pitch: voice * 0.7, volume: 0.6 }), ...this.at(e, { name: 'pop', volume: 0.5, after: 0.2 })];
      case 'beaten':
        return [...this.at(e, { name: 'crack', pitch: 1.3, volume: 0.6 }), ...this.at(e, { name: 'pop', pitch: 1.4, volume: 0.5, after: 0.08 }), ...this.at(e, { name: 'pop', pitch: 1.8, volume: 0.4, after: 0.16 })];
      case 'alert':
        return this.at(e, { name: 'hum', pitch: 0.6, volume: 0.5 });
      case 'grapple':
      case 'boarders':
        return [{ name: 'whoosh', pitch: 0.9, volume: 0.6 }, { name: 'whoosh', pitch: 1.1, volume: 0.5, after: 0.12 }, { name: 'hammer', pitch: 0.8, volume: 0.6, after: 0.4 }, { name: 'hammer', pitch: 0.9, volume: 0.5, after: 0.52 }];
      case 'taut':
        return [{ name: 'crack', pitch: 0.8, volume: 0.5 }, { name: 'ship_collision', pitch: 0.8, volume: 0.45, after: 0.05 }];
      case 'adrift':
        return [{ name: 'whoosh', pitch: 0.7, volume: 0.4 }];
      case 'rope':
        return this.at(e, { name: 'grunt_jump', pitch: voice, volume: 0.35 * loud });
      case 'swing':
        return [...this.at(e, { name: 'whoosh', pitch: 0.75, volume: 0.6 * loud }), ...this.at(e, { name: 'cheer', pitch: voice * 1.15, volume: 0.5 * loud, after: 0.25 })];
      case 'release':
        return this.at(e, { name: 'grunt_jump', pitch: voice * 1.1, volume: 0.4 * loud });
      case 'flop':
        return this.at(e, { name: 'yelp', pitch: voice * 1.25, volume: 0.6 * loud });
      case 'boarded':
        return this.at(e, { name: 'grunt_land', pitch: voice, volume: 0.45 * loud });
      case 'cutrope':
        return [...this.at(e, { name: 'whoosh', pitch: 1.6, volume: 0.5 * loud }), ...this.at(e, { name: 'crack', pitch: 1.9, volume: 0.5 * loud, after: 0.08 })];
      case 'plunder':
        return [{ name: 'cheer', pitch: voice, volume: 0.5 }, { name: 'cheer', pitch: voice * 1.2, volume: 0.4, after: 0.15 }];
      case 'scuttle':
        return [{ name: 'crack', pitch: 0.7, volume: 0.8 }, { name: 'slosh', pitch: 0.6, volume: 0.7, after: 0.2 }];
      case 'soaked':
        return [...this.at(e, { name: DROPS, pitch: 1.6, volume: 0.5 }), ...this.at(e, { name: 'yelp', pitch: voice * 1.15, volume: 0.45, after: 0.06 })];
      default:
        return [];
    }
  }

  private cue(e: GameEvent, now: number, climbs: boolean): Cue[] {
    switch (e.type) {
      case 'fired':
        if (e.weapon === 'swivel') return this.at(e, { name: CANNONS, pitch: 1.55, volume: 0.6 });
        if (e.kind === 'player') return [{ name: e.weapon === 'front' ? CANNONS : 'cannon_broadside' }];
        if (e.kind === 'fort') return this.at(e, { name: CANNONS, pitch: 0.8, volume: 0.7 });
        if (e.kind === 'galleon') return this.at(e, { name: 'cannon_broadside', volume: 0.8 });
        return this.at(e, { name: CANNONS, pitch: e.kind === 'sloop' ? 1.2 : 1, volume: 0.55 });
      case 'pirate':
        return this.pirate(e);
      case 'helm':
        return e.actor ? this.at(this.world.player, { name: 'ship_wood_hit_2', pitch: 0.7, volume: 0.3 }) : [];
      case 'shipHit':
        if (e.cause === 'burn') return [];
        return this.at(e, { name: WOOD, volume: e.kind === 'player' ? 1 : 0.8 });
      case 'shieldHit':
        return [{ name: 'ship_collision', pitch: 1.6 }];
      case 'splash':
        return this.at(e, { name: DROPS, volume: 0.45 });
      case 'islandImpact':
        return this.at(e, STRUCK[e.clay]);
      case 'thingBroken':
        if (!e.last) return this.at(e, { ...STRUCK[e.clay], volume: 0.6 });
        if (e.height < 20) return [];
        return e.clay === 'rock' || e.clay === 'stone'
          ? this.at(e, { name: 'ship_explosion_2', pitch: 0.6, volume: 0.7 })
          : [...this.at(e, { name: 'ship_wood_hit_1', pitch: 0.7, volume: 0.8 }), ...this.at(e, { name: 'ship_wood_hit_2', pitch: 0.9, volume: 0.5, after: 0.12 })];
      case 'plundered':
        return e.loot === 'coins' ? [] : [{ name: 'score_point', pitch: 1.3, volume: 0.5, after: 0.15 }];
      case 'aground':
        return this.at(e, { name: 'ship_collision', pitch: 0.5, volume: e.kind === 'player' ? 0.5 : 0.25 });
      case 'destroyed':
        return [...this.at(e, { name: BLASTS }), ...this.at(e, { name: 'ship_sinking', volume: 0.45 })];
      case 'chaserRammed':
        return [{ name: 'ship_collision' }]; // its explosion comes with 'destroyed'
      case 'scored':
        return climbs ? [] : [{ name: 'score_point', volume: 0.7 }];
      case 'combo':
        return e.multiplier > 1 ? [{ name: 'score_point', pitch: 1 + 0.12 * (e.multiplier - 1), pitchJitter: 0, volume: 0.8 }] : [];
      case 'comboLost':
        return e.multiplier >= 3 ? [{ name: 'ui_back', volume: 0.5 }] : [];
      case 'lowHealth':
        return [{ name: 'health_low', pitchJitter: 0 }];
      case 'timeWarning':
        return [{ name: 'time_warning', pitchJitter: 0 }];

      case 'dashed':
        return [{ name: 'cannonball_water_hit_1', pitch: 0.7, volume: 0.7 }];
      case 'dashReady':
        return [{ name: 'ui_hover', pitch: 1.3, volume: 0.35 }];
      case 'rammed':
        return [{ name: 'ship_collision' }, { name: 'ship_wood_hit_2' }];

      case 'chaserCharge':
        return this.at(e, { name: 'ship_wood_hit_1', pitch: 1.6, volume: 0.4 });
      case 'chaserTired':
        return this.at(e, { name: 'ui_close', pitch: 0.7, volume: 0.3 });
      case 'aiming':
        return e.kind === 'fort' || e.kind === 'galleon' ? this.at(e, { name: 'ui_click', pitch: 0.6, volume: 0.5 }) : [];
      case 'warning':
        if (e.what === 'elite') return [{ name: 'time_warning', pitch: 1.2, volume: 0.6 }];
        this.sea = 0.4;
        return [{ name: 'time_warning', pitch: 0.6 }, { name: 'time_warning', pitch: 0.6, after: 0.5 }];
      case 'bossDefeated':
        this.sea = 0.7;
        return [
          { name: 'ship_explosion_1' },
          { name: 'ship_explosion_2', after: 0.12 },
          ...[1, 1.25, 1.5].map((pitch, i) => ({ name: 'score_point', pitch, pitchJitter: 0, after: 0.35 + i * 0.12 })),
        ];
      case 'wave':
        if (this.sea > 0.4) this.sea = e.phase === 'relief' ? 0.8 : e.phase === 'peak' ? 0.6 : 0.7;
        return [];

      case 'lobbed':
        return e.source === 'volcano' ? [] : this.at({ x: e.fromX, y: e.fromY }, { name: 'cannon_fire_2', pitch: 0.6, volume: 0.5 });
      case 'shellLanded':
        return this.at(e, e.hits > 0 ? { name: 'ship_explosion_2', volume: 0.7 } : { name: 'cannonball_water_hit_2', pitch: 0.7, volume: 0.6 });
      case 'explosion':
        return this.at(e, { name: 'ship_explosion_1', pitch: 1.2 + 0.08 * Math.min(8, e.chain), pitchJitter: 0.02 });

      case 'siteHit':
        return this.at(e, { name: 'ship_collision', pitch: 1.2, volume: 0.5 });
      case 'fortDestroyed':
        return [{ name: 'ship_explosion_2', pitch: 0.7 }, { name: 'ship_collision', pitch: 0.5 }];
      case 'eruptionWarning':
        return this.at(e, { name: 'ship_explosion_1', pitch: 0.4, volume: 0.4 });
      case 'erupted':
        return this.at(e, { name: 'ship_explosion_2', pitch: 0.5, volume: 0.9 });
      case 'repairing':
        this.hammerSec = e.on ? now + HAMMER_SEC : Infinity;
        if (e.on) return [{ name: 'ui_open' }];
        return e.why === 'whole' ? [{ name: 'score_point', pitch: 0.8 }] : [];

      case 'pickupTaken': {
        if (e.kind === 'chest') return [{ name: 'ui_open' }, { name: 'score_point', after: 0.1 }];
        if (e.kind !== 'coin') return [{ name: 'ui_open' }];
        this.coins = now - this.lastCoinSec < COIN_STREAK_SEC ? this.coins + 1 : 0;
        this.lastCoinSec = now;
        return [{ name: 'score_point', pitch: Math.min(2, 1.4 + 0.05 * this.coins), pitchJitter: 0, volume: 0.35 }];
      }
      case 'healed':
        return e.source === 'port' ? [] : [{ name: 'game_resume', volume: 0.5 }];
      case 'effectStarted':
        if (e.effect === 'rapid') return [{ name: 'ui_click', pitch: 1.5 }];
        if (e.effect === 'shield') return [{ name: 'ship_collision', pitch: 1.8, volume: 0.4 }];
        return [{ name: 'ui_hover', pitch: 0.8 }];
      case 'effectEnded':
        return [{ name: 'ui_close', volume: 0.35 }];
      case 'levelUp':
        return [{ name: 'game_start', pitch: 1.2, pitchJitter: 0, volume: 0.7 }];
      case 'choiceOpened':
        return [{ name: 'ui_open', pitchJitter: 0 }];
      case 'upgradeChosen':
        return [{ name: 'ui_click' }, { name: 'game_resume', pitchJitter: 0, volume: 0.6 }];
      case 'objectiveDone':
        return [
          { name: 'score_point', pitch: 1.2, pitchJitter: 0 },
          { name: 'score_point', pitch: 1.6, pitchJitter: 0, after: 0.1 },
        ];
      default:
        return [];
    }
  }
}

import { FIXED_SEED } from './bridge/testApi';
import { planWorld, type ArenaPlan } from './config/arena';
import { clayKit } from './renderer/clay/ClayKit';

/** The sea of one match and the seed that made it. */
export interface Sea {
  seed: number;
  arena: ArenaPlan;
}

let next: Sea | null = null;

/** The sea of the next match. It is drawn ahead, so its islands can be modelled while the player reads a menu. */
export function nextSea(): Sea {
  if (!next) {
    const seed = FIXED_SEED ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    next = { seed, arena: planWorld(seed) };
  }
  return next;
}

/** Sets sail: the match after this one gets another sea. */
export function takeSea(): Sea {
  const sea = nextSea();
  next = null;
  return sea;
}

/** Models the islands of the next match; resolves as soon as those around the start are there. */
export function prepareNextSea(): Promise<void> {
  const { arena } = nextSea();
  return clayKit().prepare(arena.islands, arena.playerSpawn);
}

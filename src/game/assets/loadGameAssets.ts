import { planArena } from '../config/arena';
import { readViewport } from '../config/readViewport';
import { acquireFeltKit, releaseFeltKit } from '../renderer/felt/FeltKit';
import { canvasResolution } from '../renderer/pixiHost';
import { labelScaleFor, placeArena } from '../renderer/stage';

/** Everything a match draws, baked and kept in memory until `release()`. */
export interface GameAssets {
  release: () => void;
}

export class AssetLoadError extends Error {
  constructor(cause: unknown) {
    super('Could not prepare the felt pieces of the match', { cause });
    this.name = 'AssetLoadError';
  }
}

/**
 * Cuts all the felt a match on this screen needs, the islands of its arena included, so nothing is
 * baked during combat. Usually the menu backdrop has done most of it already. Nothing is downloaded
 * but the font. After a failure, calling again retries only the pieces that are missing.
 */
export async function loadGameAssets(onProgress: (progress: number) => void = () => {}): Promise<GameAssets> {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const view = readViewport(Math.max(1, width), Math.max(1, height));
  const arena = planArena(view);
  const { scale } = placeArena(view, arena);
  const kit = acquireFeltKit(scale * canvasResolution(view.width, view.height), labelScaleFor(scale));
  let held = true;
  const release = () => {
    if (held) releaseFeltKit(kit);
    held = false;
  };
  try {
    arena.islands.forEach((island, i) => kit.island(island, i));
    await kit.finish(onProgress);
    return { release };
  } catch (error) {
    release();
    throw new AssetLoadError(error);
  }
}

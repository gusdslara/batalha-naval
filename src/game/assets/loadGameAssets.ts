import { planArena } from '../config/arena';
import { readViewport } from '../config/readViewport';
import { clayKit } from '../renderer/clay/ClayKit';

export class AssetLoadError extends Error {
  constructor(cause: unknown) {
    super('Could not model the pieces of the match', { cause });
    this.name = 'AssetLoadError';
  }
}

/**
 * Models all the clay a match on this screen needs, the islands of its arena included, so nothing is
 * baked during combat. Usually the menu has done most of it already. After a failure, calling again
 * retries only the pieces that are missing.
 */
export async function loadGameAssets(onProgress: (progress: number) => void = () => {}): Promise<void> {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const arena = planArena(readViewport(Math.max(1, width), Math.max(1, height)));
  const kit = clayKit();
  // After a failure other pieces may still come out of the kiln: they must not hide the error.
  let failed = false;
  try {
    await Promise.all([kit.prepare(arena.islands), kit.finish((ratio) => failed || onProgress(ratio))]);
  } catch (error) {
    failed = true;
    throw new AssetLoadError(error);
  }
}

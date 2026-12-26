import { prepareNextSea } from '../nextSea';
import { clayKit } from '../renderer/clay/ClayKit';

export class AssetLoadError extends Error {
  constructor(cause: unknown) {
    super('Could not model the pieces of the match', { cause });
    this.name = 'AssetLoadError';
  }
}

/**
 * Models all the clay the next match needs, the islands around its start included. Usually the menu
 * has done most of it already. After a failure, calling again retries only the pieces that are missing.
 */
export async function loadGameAssets(onProgress: (progress: number) => void = () => {}): Promise<void> {
  // After a failure other pieces may still come out of the kiln: they must not hide the error.
  let failed = false;
  try {
    await Promise.all([clayKit().finish((ratio) => failed || onProgress(ratio)), prepareNextSea()]);
  } catch (error) {
    failed = true;
    throw new AssetLoadError(error);
  }
}

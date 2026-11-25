/**
 * Typed manifest of every file the match needs. Vite fingerprints these URLs at build time,
 * so the published build serves immutable, cacheable assets straight from /assets.
 */
import tilesSheet from '../../assets/tilesheet/tiles_sheet.png?url';
import tilesSheetRetina from '../../assets/tilesheet/tiles_sheet_retina.png?url';
import shipsSheet from '../../assets/spritesheet/ships_miscellaneous_sheet.png?url';
import shipsAtlas from '../../assets/spritesheet/ships_miscellaneous_sheet.xml?url';

const sounds = import.meta.glob('../../assets/sounds/*.wav', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const TEXTURE_FILES = {
  tiles: tilesSheet,
  tilesRetina: tilesSheetRetina,
  ships: shipsSheet,
  shipsAtlas,
} as const;

/** Sound name (file name without extension) → URL. */
export const SOUND_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(sounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]),
);

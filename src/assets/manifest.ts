/**
 * Every file the match downloads. Vite fingerprints these URLs at build time, so the published build
 * serves immutable, cacheable assets straight from /assets. The pictures are not here: the clay is
 * modelled in the browser (see clay/, ui/clay and game/renderer/clay).
 */
const sounds = import.meta.glob('../../assets/sounds/*.wav', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Sound name (file name without extension) → URL. */
export const SOUND_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(sounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]),
);

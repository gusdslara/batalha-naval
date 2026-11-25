/** Player-editable options (Options screen). Limits are documented in README.md. */
export interface GameSettings {
  /** Active play time in seconds. */
  sessionTimeSec: number;
  /** Seconds between enemy spawns. */
  spawnIntervalSec: number;
}

export const SETTINGS_LIMITS = {
  sessionTimeSec: { min: 60, max: 180, step: 10 },
  spawnIntervalSec: { min: 1, max: 10, step: 0.5 },
} as const;

export const DEFAULT_SETTINGS: GameSettings = { sessionTimeSec: 120, spawnIntervalSec: 3 };

export type SettingsErrors = Partial<Record<keyof GameSettings, string>>;

export function validateSettings(input: GameSettings): SettingsErrors {
  const errors: SettingsErrors = {};
  const { sessionTimeSec: s, spawnIntervalSec: p } = SETTINGS_LIMITS;
  if (!Number.isFinite(input.sessionTimeSec) || input.sessionTimeSec < s.min || input.sessionTimeSec > s.max) {
    errors.sessionTimeSec = `Session time must be between ${s.min} and ${s.max} seconds.`;
  }
  if (!Number.isFinite(input.spawnIntervalSec) || input.spawnIntervalSec < p.min || input.spawnIntervalSec > p.max) {
    errors.spawnIntervalSec = `Spawn time must be between ${p.min} and ${p.max} seconds.`;
  }
  return errors;
}

const STORAGE_KEY = 'pirate-battle:settings:v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
    return Object.keys(validateSettings(parsed)).length === 0 ? parsed : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private mode); the current session still uses the values.
  }
}

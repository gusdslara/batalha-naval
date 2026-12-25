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

/** The options outside their limits; the screen turns them into messages in the player's language. */
export function invalidSettings(input: GameSettings): Array<keyof GameSettings> {
  return (Object.keys(SETTINGS_LIMITS) as Array<keyof GameSettings>).filter((key) => {
    const { min, max } = SETTINGS_LIMITS[key];
    return !(input[key] >= min && input[key] <= max); // also true for NaN
  });
}

const STORAGE_KEY = 'pirate-battle:settings:v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
    return invalidSettings(parsed).length === 0 ? parsed : DEFAULT_SETTINGS;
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

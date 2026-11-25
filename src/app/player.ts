export interface PlayerProfile {
  playerId: string;
  playerName: string;
}

const KEY = 'pirate-battle:player:v1';
export const NAME_LIMITS = { min: 2, max: 18 } as const;

export function validatePlayerName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < NAME_LIMITS.min || trimmed.length > NAME_LIMITS.max) {
    return `Captain name must be ${NAME_LIMITS.min}–${NAME_LIMITS.max} characters.`;
  }
  return null;
}

/** Local single-player identity; other captains in the ranking come from MSW fixtures. */
export function loadPlayer(): PlayerProfile {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PlayerProfile | null;
    if (stored?.playerId && typeof stored.playerName === 'string') return stored;
  } catch {
    /* ignore */
  }
  const profile: PlayerProfile = { playerId: crypto.randomUUID(), playerName: 'Captain' };
  savePlayer(profile);
  return profile;
}

export function savePlayer(profile: PlayerProfile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* ignore */
  }
}

export interface PlayerProfile {
  playerId: string;
  playerName: string;
}

const KEY = 'pirate-battle:player:v1';
export const NAME_LIMITS = { min: 2, max: 18 } as const;

export function isValidPlayerName(name: string): boolean {
  const { length } = name.trim();
  return length >= NAME_LIMITS.min && length <= NAME_LIMITS.max;
}

/** Version 4 UUID. `crypto.randomUUID` is missing on plain HTTP pages (LAN address, phone test proxy). */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/** Local single-player identity; other captains in the ranking come from MSW fixtures. */
export function loadPlayer(): PlayerProfile {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PlayerProfile | null;
    if (stored?.playerId && typeof stored.playerName === 'string') return stored;
  } catch {
    /* ignore */
  }
  const profile: PlayerProfile = { playerId: newId(), playerName: 'Captain' };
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

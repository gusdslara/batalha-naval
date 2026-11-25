import { createContext, useContext } from 'react';
import type { GameSettings } from '../game/config/settings';
import type { MatchSummary } from '../game/GameSession';
import type { LastResult } from '../features/records/lastResult';
import type { PlayerProfile } from './player';

export type Screen = 'menu' | 'options' | 'game' | 'result';

export interface AppState {
  screen: Screen;
  navigate: (screen: Screen) => void;
  settings: GameSettings;
  updateSettings: (settings: GameSettings) => void;
  player: PlayerProfile;
  renamePlayer: (name: string) => void;
  lastResult: LastResult | null;
  /** Records a completed match right away (never called for abandoned ones). */
  recordMatch: (summary: MatchSummary) => void;
  /** Increments to force a brand-new match (Play Again / Restart). */
  matchNonce: number;
  startMatch: () => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

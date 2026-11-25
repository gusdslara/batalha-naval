import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { loadSettings, saveSettings, type GameSettings } from '../game/config/settings';
import type { MatchSummary } from '../game/GameSession';
import { loadLastResult, saveLastResult, type LastResult } from '../features/records/lastResult';
import { outbox } from '../features/records/outbox';
import { AppContext, type AppState, type Screen } from './appState';
import { loadPlayer, savePlayer, type PlayerProfile } from './player';

const SCREEN_KEY = 'pirate-battle:screen:v1';

/** A refresh during combat abandons the match: only non-combat screens are restored. */
function initialScreen(hasResult: boolean): Screen {
  try {
    const stored = sessionStorage.getItem(SCREEN_KEY) as Screen | null;
    if (stored === 'options') return 'options';
    if (stored === 'result' && hasResult) return 'result';
  } catch {
    /* ignore */
  }
  return 'menu';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lastResult, setLastResult] = useState<LastResult | null>(loadLastResult);
  const [screen, setScreen] = useState<Screen>(() => initialScreen(lastResult !== null));
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [player, setPlayer] = useState<PlayerProfile>(loadPlayer);
  const [matchNonce, setMatchNonce] = useState(0);

  const navigate = useCallback((next: Screen) => {
    try {
      sessionStorage.setItem(SCREEN_KEY, next);
    } catch {
      /* ignore */
    }
    setScreen(next);
  }, []);

  const recordMatch = useCallback(
    (summary: MatchSummary) => {
      const result: LastResult = {
        seed: summary.seed,
        record: {
          matchId: crypto.randomUUID(),
          playerId: player.playerId,
          playerName: player.playerName,
          endedAt: new Date().toISOString(),
          score: summary.score,
          durationMs: summary.durationMs,
          endReason: summary.endReason,
          config: summary.config,
        },
      };
      // Persist first: even if the page closes during the end banner, the match is not lost.
      saveLastResult(result);
      setLastResult(result);
      outbox.enqueue(result.record);
      try {
        sessionStorage.setItem(SCREEN_KEY, 'result');
      } catch {
        /* ignore */
      }
    },
    [player],
  );

  const value = useMemo<AppState>(
    () => ({
      screen,
      navigate,
      settings,
      updateSettings: (next) => {
        saveSettings(next);
        setSettings(next);
      },
      player,
      renamePlayer: (name) => {
        const next = { ...player, playerName: name.trim() };
        savePlayer(next);
        setPlayer(next);
      },
      lastResult,
      recordMatch,
      matchNonce,
      startMatch: () => {
        setMatchNonce((n) => n + 1);
        navigate('game');
      },
    }),
    [screen, navigate, settings, player, lastResult, recordMatch, matchNonce],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

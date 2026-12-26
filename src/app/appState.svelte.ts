import { audio } from '../game/audio/AudioEngine';
import { loadSettings, saveSettings, type GameSettings } from '../game/config/settings';
import type { CaptainLog } from '../game/config/progression';
import type { MatchSummary } from '../game/GameSession';
import { loadCaptainLog, recordFacts } from '../features/records/captainLog';
import { loadLastResult, saveLastResult, type LastResult } from '../features/records/lastResult';
import { outbox } from '../features/records/outbox';
import { loadPlayer, newId, savePlayer, type PlayerProfile } from './player';

export type Screen = 'menu' | 'options' | 'game' | 'result';

const SCREEN_KEY = 'batalha-naval:screen:v1';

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

const initialLastResult = loadLastResult();

class AppStateStore {
  lastResult = $state<LastResult | null>(initialLastResult);
  screen = $state<Screen>(initialScreen(initialLastResult !== null));
  settings = $state<GameSettings>(loadSettings());
  player = $state<PlayerProfile>(loadPlayer());
  captainLog = $state.raw<CaptainLog>(loadCaptainLog());
  matchNonce = $state(0);

  navigate = (next: Screen) => {
    try {
      sessionStorage.setItem(SCREEN_KEY, next);
    } catch {
      /* ignore */
    }
    this.screen = next;
  };

  updateSettings = (next: GameSettings) => {
    saveSettings(next);
    this.settings = next;
  };

  renamePlayer = (name: string) => {
    const next = { ...this.player, playerName: name.trim() };
    savePlayer(next);
    this.player = next;
  };

  recordMatch = (summary: MatchSummary) => {
    const { facts } = summary;
    const { log, news } = recordFacts(this.captainLog, facts);
    this.captainLog = log;
    const { kills, elites, forts, chests, objectives, cards, bestMultiplier, level, boss } = facts;
    const result: LastResult = {
      seed: summary.seed,
      facts,
      news,
      record: {
        matchId: newId(),
        playerId: this.player.playerId,
        playerName: this.player.playerName,
        endedAt: new Date().toISOString(),
        score: summary.score,
        durationMs: summary.durationMs,
        endReason: summary.endReason,
        config: summary.config,
        rulesVersion: facts.rulesVersion,
        seed: summary.seed,
        stats: { kills, elites, forts, chests, objectives, cards, bestMultiplier, level, boss },
      },
    };
    saveLastResult(result);
    this.lastResult = result;
    outbox.enqueue(result.record);
    try {
      sessionStorage.setItem(SCREEN_KEY, 'result');
    } catch {
      /* ignore */
    }
  };

  startMatch = () => {
    audio.unlock(); // always runs inside the click on Play, Restart or Play Again
    this.matchNonce += 1;
    this.navigate('game');
  };
}

export const appState = new AppStateStore();

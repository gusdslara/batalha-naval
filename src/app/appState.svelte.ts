import { audio } from '../game/audio/AudioEngine';
import { loadSettings, saveSettings, type GameSettings } from '../game/config/settings';
import type { CaptainLog } from '../game/config/progression';
import type { MatchSummary } from '../game/GameSession';
import { loadCaptainLog, recordFacts } from '../features/records/captainLog';
import { loadLastResult, saveLastResult, type LastResult } from '../features/records/lastResult';
import { outbox } from '../features/records/outbox';
import { addVoyage, loadVoyages, saveVoyages, type VoyageLog } from '../features/records/voyageLog';
import { loadPlayer, newId, savePlayer, type PlayerProfile } from './player';

export type Screen = 'menu' | 'options' | 'game' | 'result' | 'voyage';
export type GameMode = 'battle' | 'adventure';

const SCREEN_KEY = 'batalha-naval:screen:v1';

/** A refresh during combat abandons the match: only non-combat screens are restored. */
function initialScreen(hasResult: boolean): Screen {
  try {
    const stored = sessionStorage.getItem(SCREEN_KEY) as Screen | null;
    if (stored === 'options') return 'options';
    if (stored === 'result' && hasResult) return 'result';
    if (stored === 'voyage' && loadVoyages().last) return 'voyage';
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
  /** What the next match is: a quick battle against the clock, or a voyage with a crew. */
  mode = $state<GameMode>('battle');
  voyages = $state.raw<VoyageLog>(loadVoyages());
  /** The voyage that has just ended beat every one before it. */
  voyageBest = $state(false);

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

  /** A voyage goes into its own book: the ranking and the captain's log are for quick battles only. */
  recordVoyage = (summary: MatchSummary) => {
    const { log, newBest } = addVoyage(this.voyages, summary, new Date().toISOString());
    saveVoyages(log);
    this.voyages = log;
    this.voyageBest = newBest && summary.score > 0;
    try {
      sessionStorage.setItem(SCREEN_KEY, 'voyage');
    } catch {
      /* ignore */
    }
  };

  recordMatch = (summary: MatchSummary) => {
    if (summary.endReason === 'retired') return;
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

  startBattle = () => {
    this.mode = 'battle';
    this.startMatch();
  };

  startAdventure = () => {
    this.mode = 'adventure';
    this.startMatch();
  };
}

export const appState = new AppStateStore();

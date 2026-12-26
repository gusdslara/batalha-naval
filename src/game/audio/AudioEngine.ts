import { SOUND_FILES } from '../../assets/manifest';
import { SYNTH } from './voices';

export interface AudioSettings {
  master: number;
  sfx: number;
  ambience: number;
  muted: boolean;
}

const KEY = 'pirate-battle:audio:v1';
export const DEFAULT_AUDIO: AudioSettings = { master: 0.8, sfx: 0.9, ambience: 0.5, muted: false };

export function loadAudioSettings(): AudioSettings {
  try {
    return { ...DEFAULT_AUDIO, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AudioSettings>) };
  } catch {
    return DEFAULT_AUDIO;
  }
}

export interface LoopHandle {
  setLevel(level: number): void;
  stop(): void;
}

type Bus = 'sfx' | 'ambience';

export interface PlayOptions {
  volume?: number;
  /** Playback rate before the jitter: 0.5 is an octave down. */
  pitch?: number;
  pitchJitter?: number;
  bus?: Bus;
  /** Seconds to wait. */
  after?: number;
}

/** The same file at most this many times at once, and never twice within this many seconds. */
const VOICES = 3;
const APART = 0.04;

/**
 * Web Audio engine. Decodes WAVs lazily, plays one-shots with slight pitch variation so repeated
 * cannon fire doesn't sound mechanical, and keeps separate SFX/ambience buses. Audio is optional:
 * any failure degrades to silence and never blocks the game.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses: Partial<Record<Bus, GainNode>> = {};
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private settings: AudioSettings = loadAudioSettings();
  /** The page is in the background: nothing may sound until it comes back. */
  private hidden = false;
  private readonly loops = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
  /** Per file: how many are sounding or waiting, and when the last one starts. */
  private readonly voices = new Map<string, { sounding: number; last: number }>();

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.context = new Ctor();
    } catch {
      return null;
    }
    this.master = this.context.createGain();
    this.master.connect(this.context.destination);
    for (const bus of ['sfx', 'ambience'] as const) {
      const gain = this.context.createGain();
      gain.connect(this.master);
      this.buses[bus] = gain;
    }
    this.applySettings();
    return this.context;
  }

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock() {
    this.ensureContext();
    this.wake();
  }

  getSettings(): AudioSettings {
    return this.settings;
  }

  updateSettings(next: AudioSettings) {
    this.settings = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    this.applySettings();
  }

  private applySettings() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, now, 0.02);
    this.buses.sfx?.gain.setTargetAtTime(this.settings.sfx, now, 0.02);
    this.buses.ambience?.gain.setTargetAtTime(this.settings.ambience, now, 0.02);
  }

  private buffer(name: string): Promise<AudioBuffer | null> {
    let pending = this.buffers.get(name);
    if (pending) return pending;
    const url = SOUND_FILES[name];
    const context = this.ensureContext();
    const make = SYNTH[name];
    if (make && context) {
      // Made here instead of fetched: steps and voices (voices.ts).
      const samples = make(context.sampleRate);
      const made = context.createBuffer(1, samples.length, context.sampleRate);
      made.getChannelData(0).set(samples);
      pending = Promise.resolve(made);
      this.buffers.set(name, pending);
      return pending;
    }
    if (!url || !context) return Promise.resolve(null);
    pending = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => context.decodeAudioData(data))
      .catch(() => {
        this.buffers.delete(name); // allow a later retry
        return null;
      });
    this.buffers.set(name, pending);
    return pending;
  }

  /** Warms the decode cache for a list of sounds (called while the match assets load). */
  preload(names: readonly string[]) {
    for (const name of names) void this.buffer(name);
  }

  play(name: string | readonly string[], options: PlayOptions = {}) {
    const context = this.context;
    if (!context || context.state !== 'running' || this.settings.muted) return;
    const pick = typeof name === 'string' ? name : name[Math.floor(Math.random() * name.length)]!;
    void this.buffer(pick).then((buffer) => {
      const bus = this.buses[options.bus ?? 'sfx'];
      // Suspended while the sound was loading: starting it now would play it late, after the return.
      if (!buffer || !bus || context.state !== 'running') return;
      const voice = this.voices.get(pick) ?? { sounding: 0, last: -Infinity };
      const when = context.currentTime + (options.after ?? 0);
      if (voice.sounding >= VOICES || Math.abs(when - voice.last) < APART) return;
      this.voices.set(pick, voice);
      voice.sounding += 1;
      voice.last = when;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const jitter = options.pitchJitter ?? 0.05;
      source.playbackRate.value = (options.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
      const gain = context.createGain();
      gain.gain.value = options.volume ?? 1;
      source.connect(gain).connect(bus);
      source.start(when);
      source.onended = () => {
        voice.sounding -= 1;
        gain.disconnect();
      };
    });
  }

  loop(name: string, level = 1): LoopHandle {
    const context = this.ensureContext();
    let entry: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
    let stopped = false;
    let currentLevel = level;
    if (context) {
      void this.buffer(name).then((buffer) => {
        const bus = this.buses.ambience;
        if (!buffer || !bus || stopped) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = context.createGain();
        gain.gain.value = currentLevel;
        source.connect(gain).connect(bus);
        source.start();
        entry = { source, gain };
        this.loops.add(entry);
      });
    }
    return {
      setLevel: (value) => {
        currentLevel = value;
        if (entry && context) entry.gain.gain.setTargetAtTime(value, context.currentTime, 0.15);
      },
      stop: () => {
        stopped = true;
        if (!entry) return;
        try {
          entry.source.stop();
        } catch {
          /* already stopped */
        }
        entry.gain.disconnect();
        this.loops.delete(entry);
        entry = null;
      },
    };
  }

  /** The page went to the background: total silence, without losing the place of the loops. */
  suspend() {
    this.hidden = true;
    const { context } = this;
    if (context && context.state !== 'closed') void context.suspend().catch(() => {});
  }

  /** The page is visible again. If the browser still wants a gesture, the next unlock() finishes the job. */
  resume() {
    this.hidden = false;
    this.wake();
  }

  private wake() {
    const { context } = this;
    // Not only 'suspended': iOS reports 'interrupted' after a phone call.
    if (!context || this.hidden || context.state === 'running' || context.state === 'closed') return;
    void context.resume().catch(() => {});
  }
}

export const audio = new AudioEngine();

export const GAME_SOUNDS = [
  'cannon_fire_1', 'cannon_fire_2', 'cannon_fire_3', 'cannon_broadside', 'ship_wood_hit_1', 'ship_wood_hit_2',
  'cannonball_water_hit_1', 'cannonball_water_hit_2', 'ship_collision', 'ship_explosion_1', 'ship_explosion_2',
  'ship_sinking', 'score_point', 'health_low', 'time_warning', 'game_start', 'game_pause', 'game_resume',
  'game_complete', 'game_over', 'ocean_ambience_loop', 'ship_sailing_loop',
  'ui_open', 'ui_close', 'ui_click', 'ui_hover', 'ui_back',
] as const;

import { afterEach, beforeEach, expect, mock, test } from 'bun:test';

// The real list comes from Vite's import.meta.glob, which does not exist here.
await mock.module('../../../assets/manifest', () => ({ SOUND_FILES: { cannon_fire_1: '/1.wav', cannon_fire_2: '/2.wav' } }));
const { AudioEngine } = await import('../AudioEngine');

const param = () => ({ value: 1, setTargetAtTime() {} });
let started = 0;
class FakeContext {
  static last: FakeContext;
  state = 'suspended';
  currentTime = 0;
  destination = {};
  constructor() {
    FakeContext.last = this;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
  createGain() {
    return { gain: param(), connect: (next: unknown) => next, disconnect() {} };
  }
  createBufferSource() {
    return { buffer: null, playbackRate: param(), connect: (next: unknown) => next, start: () => started++, onended: null };
  }
  decodeAudioData() {
    return Promise.resolve({});
  }
}

const scope = globalThis as unknown as Record<string, unknown>;
const saved = { AudioContext: scope.AudioContext, fetch: scope.fetch };
let engine: InstanceType<typeof AudioEngine>;
beforeEach(() => {
  started = 0;
  scope.AudioContext = FakeContext;
  scope.fetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  engine = new AudioEngine();
});
afterEach(() => Object.assign(scope, saved));
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('a gesture starts the sound, also from the interrupted state iOS uses after a call', () => {
  engine.unlock();
  expect(FakeContext.last.state).toBe('running');
  FakeContext.last.state = 'interrupted';
  engine.unlock();
  expect(FakeContext.last.state).toBe('running');
});

test('nothing sounds in the background, whatever happens there, and the sound returns with the page', () => {
  engine.unlock();
  engine.suspend();
  expect(FakeContext.last.state).toBe('suspended');
  engine.unlock();
  expect(FakeContext.last.state).toBe('suspended');
  engine.resume();
  expect(FakeContext.last.state).toBe('running');
});

test('a sound that finishes loading after the page was hidden is dropped, not played late', async () => {
  engine.unlock();
  engine.play('cannon_fire_1');
  await settle();
  expect(started).toBe(1);
  engine.play('cannon_fire_2');
  engine.suspend();
  await settle();
  expect(started).toBe(1);
});

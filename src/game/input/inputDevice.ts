import { Store } from '../bridge/store';
import { canTouch, initialMode, isMobileOs, isPlayedKey, nextMode, PadWatcher, startState, type DeviceHints, type InputMode, type InputSignal } from './inputMode';

const media = (query: string) => globalThis.matchMedia?.(query).matches ?? false;

function readHints(): DeviceHints {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  const touchPoints = nav.maxTouchPoints ?? 0;
  return {
    touchPoints,
    mobileOs: isMobileOs(nav.userAgent, nav.platform, touchPoints, nav.userAgentData?.mobile),
    coarse: media('(pointer: coarse)'),
    anyCoarse: media('(any-pointer: coarse)'),
    anyFine: media('(any-pointer: fine)'),
  };
}

const hints = readHints();
/** Fixed for the visit. `fingerFirst` decides the size of plates and menus, `touchable` the shape of the arena. */
export const device = { touchable: canTouch(hints), fingerFirst: initialMode(hints) === 'touch' } as const;

/** Not a rune on purpose: Battle.svelte reads it while it mounts, and a change must not mount the match again. */
export const inputMode = new Store<{ mode: InputMode }>({ mode: initialMode(hints) });
export const fingersSteer = () => inputMode.getSnapshot().mode === 'touch';

/** Called on every frame while a pad is connected (features/menu/padMenu.ts). */
export const padFrames = new Set<(pads: ReadonlyArray<Gamepad | null>, now: number) => void>();

/** One set of listeners for the whole visit (main.ts). Capture and passive: it only watches. */
export function watchInput(): () => void {
  let state = startState(inputMode.getSnapshot().mode);
  const pads = new PadWatcher();
  const fingers = new Set<number>();
  let last: { x: number; y: number } | null = null;
  let pending: ReturnType<typeof setTimeout> | undefined;
  let raf = 0;

  const publish = () => {
    document.documentElement.dataset.input = state.mode;
    if (inputMode.getSnapshot().mode !== state.mode) inputMode.set({ mode: state.mode });
  };
  const send = (signal: InputSignal) => {
    state = nextMode(state, signal);
  };
  /** In a menu the guide changes height with the device: not while a button is being pressed, or the click is lost. */
  const settle = (target: EventTarget | null) => {
    clearTimeout(pending);
    if (target instanceof Element && target.closest('[data-match]')) publish();
  };
  const settleSoon = () => {
    clearTimeout(pending);
    pending = setTimeout(publish, 80);
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || (e.pointerType === 'pen' && device.touchable)) {
      fingers.add(e.pointerId);
      send({ type: 'fingers', count: fingers.size, at: e.timeStamp });
    } else if (e.pointerType === 'mouse' || e.pointerType === 'pen') send({ type: 'mouse-press', at: e.timeStamp });
    settle(e.target);
  };
  const onUp = (e: PointerEvent) => {
    if (fingers.delete(e.pointerId)) send({ type: 'fingers', count: fingers.size, at: e.timeStamp });
    settleSoon();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (last && e.buttons === 0) {
      send({ type: 'mouse-move', distance: Math.hypot(e.clientX - last.x, e.clientY - last.y), at: e.timeStamp });
      publish();
    }
    last = { x: e.clientX, y: e.clientY };
  };
  const onKey = (e: KeyboardEvent) => {
    const t = e.target;
    const editable = t instanceof HTMLElement && (t.isContentEditable || t.matches('textarea, select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"])'));
    if (!isPlayedKey({ key: e.key, code: e.code, repeat: e.repeat, isComposing: e.isComposing, editable })) return;
    send({ type: 'key', at: e.timeStamp });
    publish();
  };
  /** A finger lost to a system gesture or another tab must not hold the mode for ever. */
  const onLeave = () => {
    fingers.clear();
    if (state.fingers) send({ type: 'fingers', count: 0, at: performance.now() });
  };

  const readPads = () => {
    try {
      return [...(navigator.getGamepads?.() ?? [])];
    } catch {
      return []; // blocked by a permissions policy
    }
  };
  /** Frames are asked for only while a pad is connected. */
  const poll = () => {
    const list = readPads();
    raf = list.some((p) => p?.connected) ? requestAnimationFrame(poll) : 0;
    if (pads.sample(list)) {
      send({ type: 'pad', at: performance.now() });
      publish();
    }
    for (const frame of padFrames) frame(list, performance.now());
  };
  const onPad = () => {
    if (!raf) poll();
  };
  const onPadGone = (e: GamepadEvent) => {
    pads.forget(e.gamepad.index);
    if (readPads().some((p) => p?.connected)) return;
    send({ type: 'pad-lost', at: performance.now() });
    publish();
  };

  const listeners = new AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal } as const;
  window.addEventListener('pointerdown', onDown, options);
  window.addEventListener('pointerup', onUp, options);
  window.addEventListener('pointercancel', onUp, options);
  window.addEventListener('click', publish, options); // before the button's own handler: the match starts in the right mode
  window.addEventListener('pointermove', onMove, options);
  window.addEventListener('keydown', onKey, options);
  window.addEventListener('blur', onLeave, options);
  document.addEventListener('visibilitychange', onLeave, options);
  window.addEventListener('gamepadconnected', onPad, options);
  window.addEventListener('gamepaddisconnected', onPadGone, options);
  publish();
  onPad();
  return () => {
    listeners.abort();
    clearTimeout(pending);
    cancelAnimationFrame(raf);
  };
}

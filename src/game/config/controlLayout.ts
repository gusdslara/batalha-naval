/** Single source of truth for HUD and touch-control geometry (CSS px). Pure: no DOM. */
export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Rect { x: number; y: number; width: number; height: number }
export interface ViewportInfo { width: number; height: number; insets: Insets;
  /** Fingers steer now: stick and cannons are on screen. */
  touch: boolean;
  /** Fingers may steer at any moment: islands keep clear of the controls. Default: touch. */
  touchable?: boolean;
  /** Made for fingers: plates and menus never grow. Default: touch. */
  fingerFirst?: boolean }

export interface ControlLayout {
  /** Viewport minus the notch, the home indicator and rounded corners. */
  safe: Rect;
  /** Where the health plate, and the score, clock and pause group, may sit. */
  hudLeft: Rect;
  hudRight: Rect;
  /** True when both HUD groups share one full-width band (narrow screens). */
  hudBand: boolean;
  stick: Rect | null;
  guns: Rect | null;
  /** The cannon badges at the bottom of screens without touch. Ships may sail under them; they fade. */
  weapons: Rect | null;
  /** Sizes behind the --ctl-* CSS variables. */
  pad: number;
  gap: number;
  side: number;
  bow: number;
  dash: number;
  stickSize: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Uneven edge and shadow around a control: islands keep clear of it too. */
const LIP = 8;
/** Row with the level and its coins under the hull plate. */
const COINS = 24;

/**
 * Growth of plates, menus and dialogs on large screens without touch, where the sea and its ships grow
 * too. Fingers do not grow, so touch screens keep their sizes. AppShell.svelte writes it as --ui.
 */
export const uiScale = (width: number, height: number, touch: boolean) => (touch ? 1 : Math.round(clamp(Math.min(width / 1440, height / 810), 1, 1.8) * 100) / 100);

/** Below this width (a folded phone) the controls shrink below their usual minimums, as far as a thumb allows. */
const NARROW = { from: 320, to: 256 } as const;

export function layoutControls(v: ViewportInfo): ControlLayout {
  const { insets: i } = v;
  const safe = { x: i.left, y: i.top, width: Math.max(1, v.width - i.left - i.right), height: Math.max(1, v.height - i.top - i.bottom) };
  const vmin = Math.min(safe.width, safe.height);
  const narrow = clamp((NARROW.from - safe.width) / (NARROW.from - NARROW.to), 0, 1);
  const size = (share: number, least: number, most: number, folded: number) => {
    const usual = clamp(vmin * share, least, most);
    return Math.round(usual + (folded - usual) * narrow);
  };
  const pad = size(0.04, 12, 36, 6);
  const gap = size(0.02, 6, 12, 4);
  const side = size(0.145, 48, 72, 44);
  const bow = Math.round(side * 1.16);
  const dash = Math.max(44, Math.round(side * 0.86));
  const stickSize = size(0.3, 104, 156, 80);
  const ui = uiScale(v.width, v.height, v.fingerFirst ?? v.touch);
  const right = safe.x + safe.width;
  const bottom = safe.y + safe.height;

  const small = vmin < 480;
  const height = (small ? 60 : 64) * ui;
  // Below 480px the star beside the score is left out, on folded phones the plates come closer too (Hud.module.css).
  const rightWidth = narrow > 0 ? 182 : v.width < 480 ? 206 : (small ? 226 : 246) * ui;
  const hudBand = safe.width < 560;
  const leftWidth = hudBand ? Math.max(1, safe.width - rightWidth) : 264 * ui;

  const gunsWidth = side * 2 + bow + gap * 2;
  const gunsHeight = Math.max(bow + Math.round(side * 0.5), side + gap + dash);
  return {
    safe,
    hudLeft: { x: safe.x, y: safe.y, width: leftWidth, height: height + COINS * ui },
    hudRight: { x: right - Math.min(rightWidth, safe.width), y: safe.y, width: Math.min(rightWidth, safe.width), height },
    hudBand,
    pad,
    gap,
    side,
    bow,
    dash,
    stickSize,
    stick: v.touch ? { x: safe.x, y: bottom - pad - stickSize - LIP, width: pad + stickSize + LIP, height: pad + stickSize + LIP } : null,
    guns: v.touch ? { x: right - pad - gunsWidth - LIP, y: bottom - pad - gunsHeight - LIP, width: pad + gunsWidth + LIP, height: pad + gunsHeight + LIP } : null,
    // Four discs of 48px, 14px apart and 16px above the edge (Hud.module.css).
    weapons: v.touch ? null : { x: safe.x + safe.width / 2 - 125 * ui, y: bottom - 72 * ui, width: 250 * ui, height: 72 * ui },
  };
}

/** The layout as CSS custom properties; TouchControls.module.css reads nothing else. */
export const controlVars = (c: ControlLayout): Record<string, string> => ({
  '--ctl-pad': `${c.pad}px`,
  '--ctl-gap': `${c.gap}px`,
  '--ctl-side': `${c.side}px`,
  '--ctl-bow': `${c.bow}px`,
  '--ctl-dash': `${c.dash}px`,
  '--ctl-stick': `${c.stickSize}px`,
});

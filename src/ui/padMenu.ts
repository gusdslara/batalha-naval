import { padFrames } from '../game/input/inputDevice';

export interface Box { left: number; top: number; right: number; bottom: number }
export type Step = 'up' | 'down' | 'left' | 'right';

/** The nearest box in that direction; what lies off the line counts double. -1 when there is none. Pure. */
export function nearest(boxes: readonly Box[], from: Box, step: Step): number {
  const mid = (b: Box) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
  const a = mid(from);
  let best = -1;
  let least = Infinity;
  boxes.forEach((box, i) => {
    const b = mid(box);
    const along = step === 'up' ? a.y - b.y : step === 'down' ? b.y - a.y : step === 'left' ? a.x - b.x : b.x - a.x;
    if (along <= 4) return;
    const vertical = step === 'up' || step === 'down';
    const aside = vertical ? Math.max(0, box.left - from.right, from.left - box.right) : Math.max(0, box.top - from.bottom, from.top - box.bottom);
    if (!vertical && aside > 0) return; // left and right stay on the row
    const cost = along + aside * 2 + (vertical ? Math.abs(b.x - a.x) * 0.1 : 0);
    if (cost < least) [least, best] = [cost, i];
  });
  return best;
}

const FIRST_REPEAT_MS = 400;
const REPEAT_MS = 140;

/** Menus and dialogs with a gamepad: D-pad or stick moves, A presses, B goes back. */
export function watchPadMenu(): () => void {
  let held: Step | null = null;
  let repeatAt = 0;
  let before = { a: true, b: true };

  const scope = () => {
    const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]');
    return dialogs[dialogs.length - 1] ?? (document.querySelector('[data-match]') ? null : document.querySelector<HTMLElement>('main'));
  };
  const move = (root: HTMLElement, step: Step) => {
    const now = document.activeElement;
    if (now instanceof HTMLInputElement && (now.type === 'range' || now.type === 'number') && (step === 'left' || step === 'right')) {
      if (step === 'right') now.stepUp();
      else now.stepDown();
      now.dispatchEvent(new Event('input', { bubbles: true }));
      now.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const items = [...root.querySelectorAll<HTMLElement>('button, input, select, a[href]')].filter((e) => !e.matches(':disabled') && e.getClientRects().length > 0);
    const known = now instanceof HTMLElement && items.includes(now);
    const others = items.filter((e) => e !== now);
    const next = known ? others[nearest(others.map((e) => e.getBoundingClientRect()), now.getBoundingClientRect(), step)] : items[0];
    next?.focus();
    next?.scrollIntoView({ block: 'nearest' });
  };
  const back = (root: HTMLElement) => {
    if (root instanceof HTMLDialogElement) root.dispatchEvent(new Event('cancel', { cancelable: true }));
    else root.querySelector<HTMLElement>('[data-back]')?.click();
  };

  const frame = (pads: ReadonlyArray<Gamepad | null>, now: number) => {
    const pad = pads.find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return;
    const on = (i: number) => pad.buttons[i]?.pressed ?? false;
    const [x = 0, y = 0] = pad.axes;
    const step: Step | null = on(12) || y < -0.6 ? 'up' : on(13) || y > 0.6 ? 'down' : on(14) || x < -0.6 ? 'left' : on(15) || x > 0.6 ? 'right' : null;
    const a = on(0) && !before.a;
    const b = on(1) && !before.b;
    before = { a: on(0), b: on(1) };
    const root = scope();
    if (!root) return void (held = step);
    if (step && (step !== held || now >= repeatAt)) {
      repeatAt = now + (step === held ? REPEAT_MS : FIRST_REPEAT_MS);
      move(root, step);
    }
    held = step;
    if (a && document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) document.activeElement.click();
    else if (b) back(root);
  };
  padFrames.add(frame);
  return () => padFrames.delete(frame);
}

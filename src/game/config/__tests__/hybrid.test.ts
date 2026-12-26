import { expect, test } from 'bun:test';
import { planArena } from '../arena';
import { layoutControls, type Rect } from '../controlLayout';
import { VIEWPORTS } from './viewports';

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// A laptop with a touch screen, or a phone with a gamepad: the device in use changes during a match.
test.each(VIEWPORTS.map(([name, view]) => ({ name, view })))('$name: hands may change without moving the sea', ({ view }) => {
  for (const fingerFirst of [true, false]) {
    const hybrid = { ...view, touchable: true, fingerFirst };
    expect(planArena({ ...hybrid, touch: false })).toEqual(planArena({ ...hybrid, touch: true }));
    const { hudLeft, hudRight, stick, guns } = layoutControls({ ...hybrid, touch: true });
    const plates = [hudLeft, hudRight, stick!, guns!];
    plates.forEach((a, i) => plates.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
  }
});

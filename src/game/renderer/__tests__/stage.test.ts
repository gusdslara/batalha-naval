import { describe, expect, test } from 'bun:test';
import { planArena } from '../../config/arena';
import type { ViewportInfo } from '../../config/controlLayout';
import { VIEWPORTS } from '../../config/__tests__/viewports';
import { fieldRotation, labelScaleFor, placeArena, screenToFieldAngle, toField, toStage, turnDirection, turnVector, type Turn } from '../stage';

const TURNS: readonly Turn[] = [0, 1, -1];
const rect = (width: number, height: number) => ({ width, height });
/** The same device after a quarter turn. */
const rotated = ({ width, height }: ViewportInfo) => rect(height, width);

describe('placeArena', () => {
  test.each(VIEWPORTS.map(([name, view]) => ({ name, view })))('$name: upright, centred and on the whole screen', ({ view }) => {
    const arena = planArena(view);
    const place = placeArena(view, arena);
    expect(place.turn).toBe(0);
    expect(arena.width * place.scale).toBeLessThanOrEqual(view.width + 1e-6);
    expect(arena.height * place.scale).toBeLessThanOrEqual(view.height + 1e-6);
    expect(place.cx).toBeCloseTo(view.width / 2);
    expect(place.cy).toBeCloseTo(view.height / 2);
  });

  test.each(VIEWPORTS.filter(([, v]) => v.touch).map(([name, view]) => ({ name, view })))('$name: turning the device keeps the scale and the field fits', ({ view }) => {
    const arena = planArena(view);
    const before = placeArena(view, arena);
    const after = placeArena(rotated(view), arena, 0, 1);
    const ratio = Math.max(arena.width / arena.height, arena.height / arena.width);
    // Near-square screens gain nothing from a turn.
    if (ratio < 1.15) return expect(after.turn).toBe(0);
    expect(after.turn).toBe(1);
    expect(after.scale / before.scale).toBeCloseTo(1); // nothing shrinks, with a notch or without
    // And back again.
    expect(placeArena(view, arena, after.turn).turn).toBe(0);
  });

  test('a near-square view does not flicker between turned and upright', () => {
    const arena = { width: 1280, height: 720 };
    expect(placeArena(rect(1000, 1080), arena).turn).toBe(0);
    expect(placeArena(rect(1000, 1600), arena, 0, -1).turn).toBe(-1);
    expect(placeArena(rect(1000, 1600), arena, 0, 1).turn).toBe(1);
    // Once turned it keeps its direction until upright is really better.
    expect(placeArena(rect(1000, 1080), arena, 1, -1).turn).toBe(1);
    expect(placeArena(rect(1001, 1000), arena, 1).turn).toBe(0);
  });
});

describe('field, stage and screen', () => {
  const arena = { width: 653, height: 1411 };

  test('toField undoes toStage for every turn', () => {
    for (const turn of TURNS) {
      for (const [x, y] of [[0, 0], [653, 1411], [120.5, 900], [-30, 77]] as const) {
        const p = toStage(arena, turn, x, y);
        const back = toField(arena, turn, p.x, p.y);
        expect(back.x).toBeCloseTo(x, 9);
        expect(back.y).toBeCloseTo(y, 9);
      }
    }
  });

  test('toStage is the rotation the renderer applies to the field', () => {
    for (const turn of TURNS) {
      const a = fieldRotation(turn);
      const p = toStage(arena, turn, 500, 200);
      const [dx, dy] = [500 - arena.width / 2, 200 - arena.height / 2];
      expect(p.x).toBeCloseTo(dx * Math.cos(a) - dy * Math.sin(a), 9);
      expect(p.y).toBeCloseTo(dx * Math.sin(a) + dy * Math.cos(a), 9);
    }
  });

  test('a ship that follows the stick moves on screen where the stick points', () => {
    for (const turn of TURNS) {
      for (let angle = -Math.PI; angle < Math.PI; angle += 0.3) {
        const heading = screenToFieldAngle(angle, turn);
        const from = toStage(arena, turn, 300, 300);
        const to = toStage(arena, turn, 300 + Math.cos(heading) * 10, 300 + Math.sin(heading) * 10);
        expect(to.x - from.x).toBeCloseTo(Math.cos(angle) * 10, 9);
        expect(to.y - from.y).toBeCloseTo(Math.sin(angle) * 10, 9);
        expect(Math.abs(heading)).toBeLessThanOrEqual(Math.PI + 1e-9);
      }
    }
  });

  test('turnVector keeps "up" up: smoke, shadows and flames', () => {
    for (const turn of TURNS) {
      const up = turnVector(turn, 0, -1);
      const from = toStage(arena, turn, 100, 100);
      const to = toStage(arena, turn, 100 + up.x, 100 + up.y);
      expect(to.x - from.x).toBeCloseTo(0, 9);
      expect(to.y - from.y).toBeCloseTo(-1, 9);
    }
  });

  test('the field turns against the device, from any starting angle', () => {
    expect([turnDirection(0, 90), turnDirection(0, 270), turnDirection(90, 0), turnDirection(270, 0), turnDirection(180, 90)]).toEqual([-1, 1, 1, -1, 1]);
    expect(turnDirection(0, 0)).toBe(-1);
  });

  test('bars and digits grow on small screens only', () => {
    expect(labelScaleFor(1.2)).toBe(1);
    expect(labelScaleFor(0.5)).toBeCloseTo(1.4);
    expect(labelScaleFor(0.3)).toBe(1.5);
  });
});

import { describe, expect, test } from 'bun:test';
import { planWorld, VIEW_AREA } from '../../config/arena';
import { VIEWPORTS } from '../../config/__tests__/viewports';
import { FollowCamera, labelScaleFor, placeView } from '../stage';

const sea = planWorld(7);
const ship = (x: number, y: number, heading = 0, speed = 0) => ({ x, y, heading, speed });

describe('placeView', () => {
  test.each(VIEWPORTS.map(([name, view]) => ({ name, view })))('$name: fills the screen, and shows as much open sea as any other', ({ view }) => {
    const place = placeView(view, sea);
    expect(place.width * place.scale).toBeCloseTo(view.width);
    expect(place.height * place.scale).toBeCloseTo(view.height);
    const aspect = view.width / view.height;
    if (aspect >= 9 / 21 && aspect <= 21 / 9) expect(place.width * place.height).toBeCloseTo(VIEW_AREA, -2);
  });

  test('a small sea is shown whole, in the middle', () => {
    const place = placeView({ width: 1000, height: 1000 }, { width: 1280, height: 720 });
    expect(place.width).toBeCloseTo(1280);
    expect(place.left).toBeCloseTo(0);
    expect(place.top + place.height / 2).toBeCloseTo(360);
  });
});

describe('FollowCamera', () => {
  const view = { width: 1280, height: 720 };
  const middle = sea.width / 2;

  test('looks ahead of the bow, and swings round slowly when the ship turns', () => {
    const camera = new FollowCamera();
    const east = camera.centre(sea, view, ship(middle, middle, 0, 150), 0);
    expect(east.x).toBeGreaterThan(middle + 20);
    expect(east.y).toBeCloseTo(middle);
    const soon = camera.centre(sea, view, ship(middle, middle, Math.PI, 150), 1 / 60);
    expect(Math.abs(soon.x - east.x)).toBeLessThan(10);
    let later = soon;
    for (let i = 0; i < 240; i++) later = camera.centre(sea, view, ship(middle, middle, Math.PI, 150), 1 / 60);
    expect(later.x).toBeLessThan(middle - 20);
  });

  test('is bolted to the ship: the hull does not swim on the screen', () => {
    const camera = new FollowCamera();
    const a = camera.centre(sea, view, ship(middle, middle, 0.4, 150), 0);
    const b = camera.centre(sea, view, ship(middle + 37, middle + 12, 0.4, 150), 1 / 60);
    expect(b.x - a.x).toBeCloseTo(37, 5);
    expect(b.y - a.y).toBeCloseTo(12, 5);
  });

  test('time that stands still does not move it, and settle() starts afresh', () => {
    const camera = new FollowCamera();
    const a = camera.centre(sea, view, ship(middle, middle, 0, 150), 0);
    expect(camera.centre(sea, view, ship(middle, middle, 2, 150), 0)).toEqual(a);
    camera.settle();
    expect(camera.centre(sea, view, ship(middle, middle, Math.PI, 150), 0).x).toBeLessThan(middle);
  });

  test('never shows much of what lies past the limit of the sea', () => {
    const camera = new FollowCamera();
    for (const [x, y] of [[0, 0], [sea.width, sea.height], [0, sea.height]] as const) {
      camera.settle();
      const c = camera.centre(sea, view, ship(x, y, 0, 0), 0);
      expect(c.x - view.width / 2).toBeGreaterThan(-200);
      expect(c.x + view.width / 2).toBeLessThan(sea.width + 200);
      expect(c.y - view.height / 2).toBeGreaterThan(-200);
      expect(c.y + view.height / 2).toBeLessThan(sea.height + 200);
    }
  });
});

test('bars and digits grow on small screens only', () => {
  expect(labelScaleFor(1.2)).toBe(1);
  expect(labelScaleFor(0.5)).toBeCloseTo(1.4);
  expect(labelScaleFor(0.3)).toBe(1.5);
});

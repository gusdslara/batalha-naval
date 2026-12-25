import { expect, test } from 'bun:test';
import { HELM_IDLE, TouchHelm, type HelmView } from '../TouchHelm';

const BOX = { left: 100, top: 100, width: 100, height: 100 }; // centre 150,150; knob travel 36
function setup() {
  const orders: Array<[number | null, boolean]> = [];
  const views: HelmView[] = [];
  const helm = new TouchHelm((angle, thrust) => orders.push([angle, thrust]), (view) => views.push(view));
  return { helm, orders, views };
}

test('points the ship where the finger points, downwards included', () => {
  const { helm, orders, views } = setup();
  helm.down(1, 150, 150, BOX);
  expect(orders.at(-1)).toEqual([null, false]); // resting in the middle steers nothing
  for (const [x, y, angle] of [[150, 250, Math.PI / 2], [150, 50, -Math.PI / 2], [250, 150, 0], [250, 250, Math.PI / 4]] as const) {
    helm.move(1, x, y, BOX);
    expect(orders.at(-1)![0]).toBeCloseTo(angle);
    expect(orders.at(-1)![1]).toBe(true);
    expect(Math.hypot(views.at(-1)!.knobX, views.at(-1)!.knobY)).toBeCloseTo(36); // the knob stays on the stick
  }
});

test('a short pull turns without sailing', () => {
  const { helm, orders } = setup();
  helm.down(1, 160, 150, BOX);
  expect(orders).toEqual([[0, false]]);
});

test('a second finger neither steals the stick nor releases it', () => {
  const { helm, orders } = setup();
  expect(helm.down(1, 250, 150, BOX)).toBe(true);
  expect(helm.down(2, 50, 150, BOX)).toBe(false);
  helm.move(2, 50, 150, BOX);
  helm.up(2);
  expect(orders).toEqual([[0, true]]);
  helm.move(1, 150, 250, BOX);
  expect(orders.at(-1)![0]).toBeCloseTo(Math.PI / 2);
  helm.up(1);
  expect(orders.at(-1)).toEqual([null, false]);
  expect(helm.down(2, 250, 150, BOX)).toBe(true);
});

test('releasing an idle stick changes nothing (a phase change must not feed the effect that caused it)', () => {
  const { helm, orders, views } = setup();
  helm.release();
  helm.down(1, 250, 150, BOX);
  helm.release();
  helm.release();
  expect(orders).toHaveLength(2);
  expect(views).toHaveLength(2);
  expect(views.at(-1)).toBe(HELM_IDLE);
});

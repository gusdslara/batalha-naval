import { describe, expect, test } from 'bun:test';
import { planWorld } from '../../config/arena';
import { roundedRectSdf } from '../../simulation/collision';
import { nextSea, takeSea } from '../../nextSea';
import { plantsOf, shoreAt } from '../clay/islands';

/** The island that is drawn and the one that stops a ship have to be the same one. */
describe('drawn shores', () => {
  test('follow the collider: no invisible beach, no ship sailing over sand', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const island of planWorld(seed).islands) {
        const [cx, cy, turn] = [island.x + island.width / 2, island.y + island.height / 2, island.rotation ?? 0];
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
          const r = shoreAt(island, a);
          const { d } = roundedRectSdf(cx + Math.cos(a + turn) * r, cy + Math.sin(a + turn) * r, island);
          expect(Math.abs(d)).toBeLessThan(1.5);
        }
      }
    }
  });

  test('plants stand on land', () => {
    for (let seed = 1; seed <= 40; seed++) {
      planWorld(seed).islands.forEach((island, i) => {
        for (const p of plantsOf(island, i)) expect(Math.hypot(p.x, p.z)).toBeLessThan(shoreAt(island, Math.atan2(p.z, p.x)));
      });
    }
  });
});

test('the sea shown ahead is the one that is sailed, and the next match gets another', () => {
  const ahead = nextSea();
  expect(nextSea()).toBe(ahead);
  expect(takeSea()).toBe(ahead);
  expect(nextSea()).not.toBe(ahead);
});

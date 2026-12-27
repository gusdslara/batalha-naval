import { describe, expect, test } from 'bun:test';
import { createVoyageConfig } from '../../config/gameplay';
import { deckOf, floorAt, IDLE_INPUT, seatOf } from '../crew';
import { wrapAngle } from '../math';
import { EMPTY_INPUT, type InputState, type World } from '../types';
import { createWorld, stepWorld } from '../world';
import { addDummy, quietWorld, sea } from './helpers';

function voyage(seed = 1): World {
  const world = createWorld(createVoyageConfig({ arena: sea() }), seed);
  world.nextSpawnTick = Infinity;
  world.director.bossTick = Infinity;
  return world;
}

const pirate: InputState = { ...EMPTY_INPUT, pirate: { ...IDLE_INPUT } };

describe('a heavy ship', () => {
  test('on a voyage the rudder goes over little by little; in a quick battle it answers at once', () => {
    const [battle, trip] = [quietWorld(), voyage()];
    for (const world of [battle, trip]) for (let i = 0; i < 120; i++) stepWorld(world, { ...pirate, forward: true });
    const turned = (world: World) => {
      const before = world.player.heading;
      stepWorld(world, { ...pirate, forward: true, turnRight: true });
      return wrapAngle(world.player.heading - before);
    };
    const [sharp, soft] = [turned(battle), turned(trip)];
    expect(sharp).toBeGreaterThan(0.02);
    expect(soft).toBeGreaterThan(0);
    expect(soft).toBeLessThan(sharp * 0.2);
    // Held, the wheel gets her round as fast as ever, with no step in the rate of turn on the way.
    let last = soft;
    let worst = 0;
    for (let i = 0; i < 60; i++) {
      const now = turned(trip);
      worst = Math.max(worst, Math.abs(now - last));
      last = now;
    }
    expect(last).toBeGreaterThan(sharp * 0.9);
    expect(worst).toBeLessThan(sharp * 0.12);
  });

  test('a mate at the wheel holds a steady course round an enemy, without weaving', () => {
    const world = voyage(3);
    const crew = world.crew!;
    const a = seatOf(crew)!;
    // The captain leaves the wheel and stands amidships.
    stepWorld(world, { ...EMPTY_INPUT, pirate: { ...IDLE_INPUT, use: true } });
    a.x = a.prevX = 0;
    a.z = a.prevZ = 6;
    a.y = a.prevY = floorAt(deckOf('player')!, 0, 6);
    addDummy(world, 'shooter', world.player.x + 420, world.player.y - 160);
    let swings = 0;
    let side = 0;
    let steered = 0;
    for (let i = 0; i < 60 * 40; i++) {
      const before = world.player.heading;
      stepWorld(world, pirate);
      if (!crew.decks[0]!.helm || crew.decks[0]!.helm === a.id) continue;
      steered += 1;
      const rate = wrapAngle(world.player.heading - before) * 60;
      const now = rate > 0.25 ? 1 : rate < -0.25 ? -1 : 0;
      if (now !== 0 && now !== side) {
        if (side !== 0) swings += 1;
        side = now;
      }
    }
    expect(steered).toBeGreaterThan(60 * 20);
    expect(world.player.alive).toBe(true);
    // Round and round one way is a course; from side to side is not.
    expect(swings).toBeLessThanOrEqual(4);
  });
});

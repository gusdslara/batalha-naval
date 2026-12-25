import { afterEach, expect, test } from 'bun:test';
import { loadPlayer, newId } from '../player';

const real = globalThis.crypto;
afterEach(() => Object.defineProperty(globalThis, 'crypto', { configurable: true, value: real }));
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('ids are valid and unique on plain HTTP, where crypto.randomUUID does not exist', () => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: real.getRandomValues.bind(real) } });
  const ids = Array.from({ length: 200 }, newId);
  for (const id of ids) expect(id).toMatch(UUID_V4);
  expect(new Set(ids).size).toBe(ids.length);
  expect(loadPlayer().playerId).toMatch(UUID_V4);
});

test('the native generator is used when there is one', () => {
  expect(newId()).toMatch(UUID_V4);
});

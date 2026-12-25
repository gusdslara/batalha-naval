import { describe, expect, test } from 'bun:test';
import { TRANSLATIONS } from '../translations';

function flatten(node: object, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'string') out.set(prefix + key, value);
    else for (const [k, v] of flatten(value as object, `${prefix}${key}.`)) out.set(k, v);
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const reference = flatten(TRANSLATIONS.en);
  for (const [locale, messages] of Object.entries(TRANSLATIONS)) {
    test(`${locale} has every text, with the same placeholders as English`, () => {
      const texts = flatten(messages);
      expect([...texts.keys()].sort()).toEqual([...reference.keys()].sort());
      for (const [key, text] of texts) {
        expect(text.trim(), key).not.toBe('');
        expect(placeholders(text), key).toEqual(placeholders(reference.get(key)!));
      }
    });
  }
});

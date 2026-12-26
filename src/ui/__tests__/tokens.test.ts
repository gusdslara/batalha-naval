import { describe, expect, test } from 'bun:test';
import { Glob } from 'bun';

/** Written from script while the app runs, so no stylesheet defines them. */
const RUNTIME = [/^--clay-tex$/, /^--(skin|disc)-/, /^--dpr$/, /^--ctl-/];

describe('CSS tokens', () => {
  test('every var() without a fallback refers to a property that exists', async () => {
    const src = `${import.meta.dir}/../..`;
    const used = new Map<string, string>();
    const defined = new Set<string>();
    for await (const path of new Glob('**/*.{css,svelte}').scan(src)) {
      const text = await Bun.file(`${src}/${path}`).text();
      for (const [, name] of text.matchAll(/var\((--[\w-]+)\)/g)) used.set(name!, path);
      for (const [, name] of text.matchAll(/(--[\w-]+)\s*:/g)) defined.add(name!);
      for (const [, name] of text.matchAll(/@property\s+(--[\w-]+)/g)) defined.add(name!);
    }
    const missing = [...used].filter(([name]) => !defined.has(name) && !RUNTIME.some((r) => r.test(name)));
    expect(missing).toEqual([]);
  });
});

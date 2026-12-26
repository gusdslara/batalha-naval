import { describe, expect, test } from 'bun:test';
import { TRANSLATIONS } from '../../../i18n/translations';
import { TITLE_STACKED, TITLE_WIDE } from '../title';

describe('the sign of the game', () => {
  test('spells the name of the game in every layout and language', () => {
    for (const { meta } of Object.values(TRANSLATIONS)) {
      for (const layout of [TITLE_WIDE, TITLE_STACKED]) {
        expect(layout.rows.map((row) => row.text).join(' ')).toBe(meta.title.toUpperCase());
      }
    }
  });
});

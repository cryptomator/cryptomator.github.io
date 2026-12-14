import { describe, expect, it } from 'vitest';
import { t } from './i18n';

describe('t', () => {
  it('fails on a key missing in both languages', () => {
    expect(() => t('de', 'no_such_key')).toThrow('Missing i18n key "no_such_key" in en and de');
  });
});

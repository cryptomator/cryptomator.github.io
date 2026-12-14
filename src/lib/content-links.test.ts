import { describe, expect, it } from 'vitest';
import { contentPathLookup } from './content-links.mjs';

describe('contentPathLookup', () => {
  it('resolves a path to the first published candidate, skipping a draft page that shadows a section', () => {
    const links = contentPathLookup([
      { id: 'foo.de', url: undefined },
      { id: 'foo/_index.de', url: '/de/foo/' },
    ]);
    expect(links.resolve('/foo/', 'de')).toBe('/de/foo/');
  });
});

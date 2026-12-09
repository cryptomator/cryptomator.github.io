import { describe, expect, it } from 'vitest';
import { removeBlockWhitespace } from './block-whitespace.mjs';

describe('removeBlockWhitespace', () => {
  it('strips the whitespace around block tags', () => {
    expect(removeBlockWhitespace('<div>\n  <p>a</p> <p>b</p>\n</div>')).toBe('<div><p>a</p><p>b</p></div>');
  });

  it('leaves an island untouched', () => {
    const island = '<astro-island uid="1"><form><p>a</p> <div>b</div> <altcha-widget></altcha-widget></form></astro-island>';
    expect(removeBlockWhitespace(`<div>\n${island}\n</div>`)).toBe(`<div>${island}</div>`);
  });
});

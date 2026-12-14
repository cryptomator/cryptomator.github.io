import { describe, expect, it, vi } from 'vitest';
import type { Entry } from './content';
import { markdownify } from './markdown';

vi.mock('./content', () => ({ contentLinks: { resolve: () => undefined, pageUrl: () => undefined } }));

const page = { id: 'blog/2020-01-01-post.en', filePath: 'content/blog/2020-01-01-post.en.md' } as Entry;

describe('markdownify', () => {
  it('fails on a relative image, which the direct render would leave without a src', async () => {
    await expect(markdownify('![x](./a.png)', page)).rejects.toThrow('Content entry "blog/2020-01-01-post.en" links the relative image ./a.png');
  });

  it('renders a root-relative image', async () => {
    expect(await markdownify('![x](/img/a.png)', page)).toBe('<img src="/img/a.png" alt="x">');
  });
});

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { describe, expect, it } from 'vitest';
import { markdownOptions } from './options.mjs';

const GERMAN_POST = pathToFileURL(join(process.cwd(), 'content/blog/2020-01-01-post.de.md'));
const PAGE_URL = '/de/blog/2020/01/01/post/';

function stubLinks(urls: Record<string, string>, pageUrl: string | undefined) {
  return {
    resolve: (path: string, lang: string) => urls[`${path}.${lang}`],
    pageUrl: () => pageUrl,
  };
}

async function render(source: string, links = stubLinks({ '/contact/.de': '/de/contact/' }, PAGE_URL)) {
  const processor = await createMarkdownProcessor(markdownOptions(links));
  return (await processor.render(source, { fileURL: GERMAN_POST })).code;
}

function hrefOf(html: string): string | null {
  return new DOMParser().parseFromString(html, 'text/html').querySelector('a')!.getAttribute('href');
}

describe('remarkPageLinks', () => {
  it('points a content-path link at the page in the post language', async () => {
    expect(hrefOf(await render('[x](/contact/)'))).toBe('/de/contact/');
  });

  it('resolves a reference-style link', async () => {
    expect(hrefOf(await render('[x][r]\n\n[r]: /contact/'))).toBe('/de/contact/');
  });

  it('puts the page URL in front of a fragment-only link', async () => {
    expect(hrefOf(await render('[x](#top)'))).toBe(`${PAGE_URL}#top`);
  });

  it('keeps a bare fragment when the page has no URL', async () => {
    expect(hrefOf(await render('[x](#top)', stubLinks({}, undefined)))).toBe('#top');
  });

  it('keeps the query and fragment of a resolved link', async () => {
    expect(hrefOf(await render('[x](/contact/?a=1&b=2#f)'))).toBe('/de/contact/?a=1&b=2#f');
  });

  it('leaves an unknown path as written', async () => {
    expect(hrefOf(await render('[x](/nowhere/)'))).toBe('/nowhere/');
  });

  it('leaves a reference-style image as written', async () => {
    expect(await render('![a][r]\n\n[r]: /img/x.png')).toContain('src="/img/x.png"');
  });

  it('leaves raw HTML anchors as written', async () => {
    const html = await render('<a href="/pricing/">p</a> <a href="#row-1">r</a>', stubLinks({ '/pricing/.de': '/de/pricing/' }, PAGE_URL));
    expect(html).toContain('href="/pricing/"');
    expect(html).toContain('href="#row-1"');
  });

  it('leaves absolute and mailto links as written', async () => {
    const html = await render('[a](https://example.com/contact/) [m](mailto:x@example.com)');
    expect(html).toContain('href="https://example.com/contact/"');
    expect(html).toContain('href="mailto:x@example.com"');
  });

  it('asks the lookup again on each render of the same processor, caching no resolution', async () => {
    const urls = { '/contact/.de': '/de/contact/' };
    const processor = await createMarkdownProcessor(markdownOptions(stubLinks(urls, PAGE_URL)));
    await processor.render('[x](/contact/)', { fileURL: GERMAN_POST });
    urls['/contact/.de'] = '/de/kontakt/';
    expect(hrefOf((await processor.render('[x](/contact/)', { fileURL: GERMAN_POST })).code)).toBe('/de/kontakt/');
  });
});

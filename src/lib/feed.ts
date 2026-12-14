import { byDateDescending, isListed, permalink, regularPages, type Lang } from './content';
import { rfc822Date } from './dates';
import { escapeXml } from './escape.mjs';
import { absoluteUrl, languagePrefix } from './i18n';
import { renderEntry } from './markdown';

// Hugo's RSS output makes root-relative `href`, `src` and `srcset` URLs absolute.
function absolutizeUrls(html: string, site: URL): string {
  return html
    .replace(/\b(href|src)="(\/(?!\/)[^"]*)"/g, (_, attribute, path) => `${attribute}="${absoluteUrl(path, site)}"`)
    .replace(
      /\bsrcset="([^"]*)"/g,
      (_, srcset: string) => `srcset="${srcset.replace(/(^|,\s*)(\/(?!\/)[^\s,]+)/g, (__, separator, path) => `${separator}${absoluteUrl(path, site)}`)}"`,
    );
}

// Go's `Mon, 02 Jan 2006 15:04:05 -0700`, in UTC.
const goDate = (date: Date) => date.toUTCString().replace(/GMT$/, '+0000');

/** The language's RSS feed of the ten newest blog posts, as Hugo's `layouts/_default/list.xml` rendered it. */
export async function feed(lang: Lang, site: URL): Promise<Response> {
  const home = absoluteUrl(`${languagePrefix(lang)}/`, site);
  const posts = regularPages('blog', lang).filter(isListed).sort(byDateDescending).slice(0, 10);
  const items = await Promise.all(
    posts.map(async (post) => {
      const url = absoluteUrl(permalink(post), site);
      const categories = (post.data.tags ?? []).map((tag) => `<category>${escapeXml(tag)}</category>`).join('');
      return `<item><title>${escapeXml(post.data.title)}</title><description>${escapeXml(absolutizeUrls(await renderEntry(post), site))}</description><pubDate>${rfc822Date(post)}</pubDate><link>${escapeXml(url)}</link><guid isPermaLink="true">${escapeXml(url)}</guid>${categories}</item>`;
    }),
  );
  const xml = `<?xml version="1.0" encoding="utf-8" standalone="yes"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Cryptomator Blog</title><description>Recent Blog Posts on cryptomator.org</description><link>${home}</link><language>${lang}</language><atom:link href="${home}feed.xml" rel="self" type="application/rss+xml"/><image><url>${absoluteUrl('/img/logo.png', site)}</url><title>Cryptomator Blog</title><link>${home}</link></image><lastBuildDate>${goDate(new Date())}</lastBuildDate>${items.join('')}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}

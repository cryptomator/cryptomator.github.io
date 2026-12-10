import { dirOf, isIndex, isListed, langOf, permalink, translationsOf, type Entry, type Lang } from './content';
import { isoDateTime, sourceOf } from './dates';
import { escapeXml } from './escape.mjs';
import { dateParts } from './permalinks.mjs';
import { absoluteUrl, byLanguage, languages, locales } from './i18n';
import { routedEntries } from './routes';

const XML_DECLARATION = '<?xml version="1.0" encoding="utf-8" standalone="yes"?>';

// Hugo's `.Lastmod`: the front-matter `lastmod`, else the `date`, as written in the entry's own file.
function modifiedAt(entry: Entry): string | undefined {
  const key = ['lastmod', 'date'].find((name) => dateParts(sourceOf(entry), name));
  return key && isoDateTime(entry, key);
}

function newest(pages: Entry[]): string | undefined {
  return pages
    .map(modifiedAt)
    .filter((date): date is string => date !== undefined)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}

/** Hugo's sitemap `lastmod`: the page's own, else for a list page its newest descendant's, else none. */
function lastmodOf(entry: Entry, sitemapEntries: Entry[]): string | undefined {
  const own = modifiedAt(entry);
  if (own || !isIndex(entry)) {
    return own;
  }
  const dir = dirOf(entry);
  return newest(sitemapEntries.filter((other) => langOf(other) === langOf(entry) && (dir === '' || other.id.startsWith(`${dir}/`))));
}

function response(xml: string): Response {
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

/** Pages listed in the language's sitemap: every routed page that is not excluded from lists. */
function sitemapEntries(lang: Lang): Entry[] {
  return routedEntries().filter((entry) => langOf(entry) === lang && isListed(entry));
}

export function languageSitemap(lang: Lang, site: URL): Response {
  const listed = sitemapEntries(lang);
  const urls = listed.map((entry) => {
    const lastmod = lastmodOf(entry, listed);
    const versions = [entry, ...translationsOf(entry)].sort((a, b) => byLanguage(langOf(a), langOf(b)));
    const alternates =
      versions.length > 1
        ? versions
            .map((version) => `<xhtml:link rel="alternate" hreflang="${locales[langOf(version)]}" href="${escapeXml(absoluteUrl(permalink(version), site))}"/>`)
            .join('')
        : '';
    return `<url><loc>${escapeXml(absoluteUrl(permalink(entry), site))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${alternates}</url>`;
  });
  return response(
    `${XML_DECLARATION}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>`,
  );
}

export function sitemapIndex(site: URL): Response {
  const sitemaps = languages.map((lang) => {
    const lastmod = newest(sitemapEntries(lang));
    return `<sitemap><loc>${absoluteUrl(`/${lang}/sitemap.xml`, site)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</sitemap>`;
  });
  return response(`${XML_DECLARATION}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemaps.join('')}</sitemapindex>`);
}

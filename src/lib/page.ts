import { dirOf, isIndex, langOf, permalink, translationsOf, type Entry, type Lang } from './content';
import { markdownify, plainify } from './markdown';
import { languagePrefix } from './i18n';
import type { Data } from './data';

export type Params = Record<string, Data>;

/** What a Hugo template reads from its page context, for the layouts to share. */
export interface Page {
  lang: Lang;
  /** Hugo's `.RelPermalink`. */
  path: string;
  title: string;
  params: Params;
  isHome: boolean;
  /** A list page (home, section, paginator), Hugo's `.IsNode`. */
  isNode: boolean;
  /** The first directory below content/, Hugo's `.Section`. */
  section: string;
  /** Hugo's `.Type`: the `type` front matter, else the section, else `page`. */
  type: string;
  /** Hugo's `.Summary` as HTML; only blog posts have one. */
  summary?: string;
  /** The other languages' versions, Hugo's `.Translations`. */
  translations: { lang: Lang; path: string }[];
  pageNumber: number;
  entry?: Entry;
}

export async function pageOf(entry: Entry, pageNumber = 1): Promise<Page> {
  const lang = langOf(entry);
  const section = dirOf(entry).split('/')[0];
  const isHome = isIndex(entry) && section === '';
  return {
    lang,
    path: permalink(entry),
    title: entry.data.title ?? '',
    params: entry.data,
    isHome,
    isNode: isIndex(entry),
    section,
    type: entry.data.type ?? (section || 'page'),
    summary: section === 'blog' && !isIndex(entry) ? await markdownify(entry.data.summary, entry) : undefined,
    translations: translationsOf(entry).map((translation) => ({ lang: langOf(translation), path: permalink(translation) })),
    pageNumber,
    entry,
  };
}

export function notFoundPage(lang: Lang): Page {
  const other: Lang = lang === 'en' ? 'de' : 'en';
  return {
    lang,
    path: `${languagePrefix(lang)}/404.html`,
    title: '404 Page not found',
    params: {},
    isHome: false,
    isNode: false,
    section: '',
    type: 'page',
    translations: [{ lang: other, path: `${languagePrefix(other)}/404.html` }],
    pageNumber: 1,
  };
}

export const isBlogPost = (page: Page) => page.section === 'blog' && !page.isNode;

/** Hugo's `.Summary` in an attribute: the text without tags. */
export const summaryText = (page: Page) => plainify(page.summary ?? '');

/** Whether the page's URL can carry a Hub billing session (`?session=`), a bearer credential that analytics must not record. */
export function carriesHubSession(page: Page): boolean {
  return page.type === 'hub-billing' || page.type === 'hub-register';
}

/** Whether the page shows the Hub lockup in the nav. */
export function isHubNav(page: Page): boolean {
  return Boolean(page.params.hubNav) || page.path.startsWith(`${languagePrefix(page.lang)}/hub/`) || page.type === 'solutions';
}

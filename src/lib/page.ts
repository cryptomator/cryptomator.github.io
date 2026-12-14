import { dirOf, isIndex, langOf, permalink, translationsOf, type Entry, type Lang } from './content';
import { markdownify, plainify } from './markdown';
import { languagePrefix } from './i18n';

export type Params = Entry['data'];

/** What a Hugo template reads from its page context, for the layouts to share. */
export interface Page {
  lang: Lang;
  /** Hugo's `.RelPermalink`. */
  path: string;
  title: string;
  params: Params;
  isHome: boolean;
  /** Hugo's `.Summary` as HTML; only blog posts have one. */
  summary?: string;
  /** The other languages' versions, Hugo's `.Translations`. */
  translations: { lang: Lang; path: string }[];
  pageNumber: number;
  entry?: Entry;
}

const isPost = (entry: Entry) => dirOf(entry) === 'blog' && !isIndex(entry);

export async function pageOf(entry: Entry, pageNumber = 1): Promise<Page> {
  const lang = langOf(entry);
  return {
    lang,
    path: permalink(entry),
    title: entry.data.title ?? '',
    params: entry.data,
    isHome: isIndex(entry) && dirOf(entry) === '',
    summary: isPost(entry) ? await markdownify(entry.data.summary, entry) : undefined,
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
    translations: [{ lang: other, path: `${languagePrefix(other)}/404.html` }],
    pageNumber: 1,
  };
}

export const isBlogPost = (page: Page) => page.entry !== undefined && isPost(page.entry);

/** Hugo's `.Summary` in an attribute: the text without tags. */
export const summaryText = (page: Page) => plainify(page.summary ?? '');

/** Whether the page shows the Hub lockup in the nav. */
export function isHubNav(page: Page): boolean {
  const prefix = languagePrefix(page.lang);
  return Boolean(page.params.hubNav) || page.path.startsWith(`${prefix}/hub/`) || page.path.startsWith(`${prefix}/solutions/`);
}

import { entries, isIndex, isListed, isRendered, regularPages, routePath, type Entry, type Lang } from './content';
import { languagePrefix, languages } from './i18n';
import { PAGE_SIZE } from './pagination';

/** The `[...lang]` param of a language: its URL prefix without the slash, none for the language at the root. */
const langParam = (lang: Lang) => languagePrefix(lang).slice(1) || undefined;

export function routeLang(params: { lang?: string }): Lang {
  return languages.find((lang) => langParam(lang) === params.lang)!;
}

/** `getStaticPaths` entries for a `[...lang]` route that serves one page per language. */
export function languagePaths() {
  return languages.map((lang) => ({ params: { lang: langParam(lang) } }));
}

/** `getStaticPaths` entries for a section's rendered pages, keyed by the last path segment. */
export function sectionPaths(dir: string) {
  return languages.flatMap((lang) =>
    regularPages(dir, lang)
      .filter(isRendered)
      .map((entry) => ({ params: { lang: langParam(lang), slug: routePath(entry).replace(/\/$/, '').split('/').pop()! }, props: { entry } })),
  );
}

/** `getStaticPaths` entries for the blog's dated post URLs. */
export function blogPostPaths() {
  return languages.flatMap((lang) =>
    regularPages('blog', lang)
      .filter(isRendered)
      .map((entry) => {
        const match = routePath(entry).match(new RegExp(`^${languagePrefix(lang)}/blog/([^/]+)/([^/]+)/([^/]+)/([^/]+)/$`));
        if (!match) {
          throw new Error(
            `Content entry "${entry.id}" has the permalink "${routePath(entry)}", which the /blog/<year>/<month>/<day>/<slug>/ route cannot serve`,
          );
        }
        const [, year, month, day, slug] = match;
        return { params: { lang: langParam(lang), year, month, day, slug }, props: { entry } };
      }),
  );
}

/** `getStaticPaths` entries for the blog's list pages after the first. */
export function blogPagerPaths() {
  return languages.flatMap((lang) => {
    const totalPages = Math.ceil(regularPages('blog', lang).filter(isListed).length / PAGE_SIZE);
    return Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => ({ params: { lang: langParam(lang), page: String(index + 2) } }));
  });
}

/** `getStaticPaths` entries for the downloads-thanks pages, whose `url:` front matter puts them at `/downloads/<platform>/thanks/`. */
export function thanksPaths() {
  return languages.flatMap((lang) =>
    regularPages('downloads-thanks', lang)
      .filter(isRendered)
      .map((entry) => {
        const match = routePath(entry).match(new RegExp(`^${languagePrefix(lang)}/downloads/([^/]+)/thanks/$`));
        if (!match) {
          throw new Error(`Content entry "${entry.id}" has the permalink "${routePath(entry)}", which the /downloads/<platform>/thanks/ route cannot serve`);
        }
        return { params: { lang: langParam(lang), platform: match[1] }, props: { entry } };
      }),
  );
}

// The downloads-thanks list page is not published; only its pages are.
const UNPUBLISHED_INDEXES = ['downloads-thanks/_index'];

/** Every entry that has a page of its own, one per URL. */
export function routedEntries(): Entry[] {
  return entries.filter((entry) => isRendered(entry) && !(isIndex(entry) && UNPUBLISHED_INDEXES.some((id) => entry.id.startsWith(`${id}.`))));
}

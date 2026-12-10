import { entries, isIndex, isListed, isRendered, regularPages, routePath, type Entry, type Lang } from './content';
import { languagePrefix } from './i18n';
import { PAGE_SIZE } from './pagination';

/** `getStaticPaths` entries for a section's rendered pages, keyed by the last path segment. */
export function sectionPaths(dir: string, lang: Lang) {
  return regularPages(dir, lang)
    .filter(isRendered)
    .map((entry) => ({ params: { slug: routePath(entry).replace(/\/$/, '').split('/').pop()! }, props: { entry } }));
}

/** `getStaticPaths` entries for the blog's dated post URLs. */
export function blogPostPaths(lang: Lang) {
  return regularPages('blog', lang)
    .filter(isRendered)
    .map((entry: Entry) => {
      const [year, month, day, slug] = routePath(entry)
        .split('/')
        .filter(Boolean)
        .slice(lang === 'en' ? 1 : 2);
      return { params: { year, month, day, slug }, props: { entry } };
    });
}

/** `getStaticPaths` entries for the blog's list pages after the first. */
export function blogPagerPaths(lang: Lang) {
  const totalPages = Math.ceil(regularPages('blog', lang).filter(isListed).length / PAGE_SIZE);
  return Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => ({ params: { page: String(index + 2) } }));
}

/** `getStaticPaths` entries for the downloads-thanks pages, whose `url:` front matter puts them at `/downloads/<platform>/thanks/`. */
export function thanksPaths(lang: Lang) {
  return regularPages('downloads-thanks', lang)
    .filter(isRendered)
    .map((entry) => {
      const match = routePath(entry).match(new RegExp(`^${languagePrefix(lang)}/downloads/([^/]+)/thanks/$`));
      if (!match) {
        throw new Error(`Content entry "${entry.id}" has the permalink "${routePath(entry)}", which the /downloads/<platform>/thanks/ route cannot serve`);
      }
      return { params: { platform: match[1] }, props: { entry } };
    });
}

// The downloads-thanks list page is not published; only its pages are.
const UNPUBLISHED_INDEXES = ['downloads-thanks/_index'];

/** Every entry that has a page of its own, one per URL. */
export function routedEntries(): Entry[] {
  return entries.filter((entry) => isRendered(entry) && !(isIndex(entry) && UNPUBLISHED_INDEXES.some((id) => entry.id.startsWith(`${id}.`))));
}

import { pageIds } from './permalinks.mjs';

/**
 * Hugo's `GetPage` by content path, over `{ id, url }` records where an unpublished entry has no `url`.
 * `resolve` answers the first published candidate's URL in the language, so a draft `foo.<lang>`
 * never masks a published `foo/_index.<lang>`.
 */
export function contentPathLookup(entries) {
  const urls = new Map(entries.map(({ id, url }) => [id, url]));
  return {
    resolve: (path, lang) =>
      pageIds(path, lang)
        .map((id) => urls.get(id))
        .find(Boolean),
    pageUrl: (id) => urls.get(id),
  };
}

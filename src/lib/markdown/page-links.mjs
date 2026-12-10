import { visit } from 'unist-util-visit';
import { contentIdOf, readContentEntries } from '../content-files.mjs';
import { pageIds, permalinkOf, splitId } from '../permalinks.mjs';
import { published } from '../publication.mjs';

const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const URL_PARTS = /^([^?#]*)(\?[^#]*)?(#.*)?$/;

let index;
let indexedEntries;

// Every published entry's URL by id, rebuilt when the dev server has re-read the files.
function contentIndex() {
  const entries = readContentEntries();
  if (entries !== indexedEntries) {
    index = new Map(entries.map(({ id, data, source }) => [id, published(data) ? encodeURI(permalinkOf(id, data, source)) : undefined]));
    indexedEntries = entries;
  }
  return index;
}

// Hugo's `GetPage` by content path, in the given language.
function pageUrl(path, lang) {
  return pageIds(path, lang)
    .map((id) => contentIndex().get(id))
    .find(Boolean);
}

function resolve(url, page) {
  if (url.startsWith('#')) {
    return `${page.url ?? ''}${url}`;
  }
  if (!url || ABSOLUTE_URL.test(url)) {
    return url;
  }
  const [, path, query = '', fragment = ''] = URL_PARTS.exec(url);
  const target = pageUrl(path, page.lang);
  return target === undefined ? url : `${target}${query}${fragment}`;
}

/**
 * Hugo's embedded link render hook on a multilingual site: a Markdown link to a content
 * path points at that page in the current language, and a fragment-only link gets the
 * current page's path in front. Other links stay as written.
 */
export default function remarkPageLinks() {
  return (tree, file) => {
    const id = file.path && contentIdOf(file.path);
    if (!id) {
      return;
    }
    const page = { lang: splitId(id).lang, url: contentIndex().get(id) };
    visit(tree, ['link', 'definition'], (node) => {
      node.url = resolve(node.url, page);
    });
  };
}

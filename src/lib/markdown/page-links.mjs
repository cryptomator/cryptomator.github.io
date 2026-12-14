import { visit } from 'unist-util-visit';
import { contentIdOf } from '../content-files.mjs';
import { splitId } from '../permalinks.mjs';

const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const URL_PARTS = /^([^?#]*)(\?[^#]*)?(#.*)?$/;

function resolve(url, page, links) {
  if (url.startsWith('#')) {
    return `${page.url ?? ''}${url}`;
  }
  if (!url || ABSOLUTE_URL.test(url)) {
    return url;
  }
  const [, path, query = '', fragment = ''] = URL_PARTS.exec(url);
  const target = links.resolve(path, page.lang);
  return target === undefined ? url : `${target}${query}${fragment}`;
}

/**
 * Hugo's embedded link render hook on a multilingual site: a Markdown link to a content
 * path points at that page in the current language, and a fragment-only link gets the
 * current page's path in front. Other links stay as written. `links` answers content
 * paths and page URLs (`contentPathLookup`).
 */
export default function remarkPageLinks({ links }) {
  return (tree, file) => {
    const id = file.path && contentIdOf(file.path);
    if (!id) {
      return;
    }
    const page = { lang: splitId(id).lang, url: links.pageUrl(id) };
    visit(tree, ['link', 'definition'], (node) => {
      node.url = resolve(node.url, page, links);
    });
  };
}

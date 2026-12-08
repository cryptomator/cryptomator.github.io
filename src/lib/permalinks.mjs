// Hugo's language and URL rules for a content entry.
// An entry id is its path below content/ without the extension, e.g. `blog/2025-07-24-x.en`.

export const languages = ['en', 'de'];
export const locales = { en: 'en-US', de: 'de-DE' };

export function languagePrefix(lang) {
  return lang === 'en' ? '' : `/${lang}`;
}

export function splitId(id) {
  const match = /^(?:(.*)\/)?([^/]+)\.([a-z]{2})$/.exec(id);
  if (!match) {
    throw new Error(`Content id "${id}" does not end in .<lang>`);
  }
  const [, dir = '', base, lang] = match;
  return { dir, base, lang };
}

const DATE_LITERALS = {};

// A front-matter date exactly as written, before any time zone conversion, which is what Hugo
// formats permalinks and dates from.
export function dateParts(source, key = 'date') {
  DATE_LITERALS[key] ??= new RegExp(`^${key}:\\s*['"]?(\\d{4})-(\\d{2})-(\\d{2})(?:[T ](\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d+)?(Z|[+-]\\d{2}:?\\d{2})?)?`, 'm');
  const match = DATE_LITERALS[key].exec(source);
  if (!match) {
    return undefined;
  }
  const [, year, month, day, hours = '00', minutes = '00', seconds = '00', zone] = match;
  return { year, month, day, hours, minutes, seconds, zone };
}

// Hugo's `GetPage` lookup: the candidate ids of a content path in one language.
export function pageIds(path, lang) {
  const key = path.replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
  return key ? [`${key}.${lang}`, `${key}/_index.${lang}`] : [`_index.${lang}`];
}

function withTrailingSlash(path) {
  return path.endsWith('/') ? path : `${path}/`;
}

export function permalinkOf(id, data, source) {
  const { dir, base, lang } = splitId(id);
  const prefix = languagePrefix(lang);
  if (data.url) {
    return withTrailingSlash(data.url);
  }
  if (base === '_index') {
    return withTrailingSlash(`${prefix}/${dir}`);
  }
  if (dir === 'blog') {
    const parts = dateParts(source);
    if (!parts) {
      throw new Error(`Blog post "${id}" has no date`);
    }
    return `${prefix}/blog/${parts.year}/${parts.month}/${parts.day}/${data.slug ?? base}/`;
  }
  return `${prefix}/${dir ? `${dir}/` : ''}${data.slug ?? base}/`;
}

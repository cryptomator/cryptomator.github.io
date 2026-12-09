import { parse } from 'yaml';
import type { Lang } from './content';
import { languagePrefix, languages as languageList, locales as localeTable } from './permalinks.mjs';

type Translations = Record<string, string>;

const files = import.meta.glob<string>('../../i18n/*.yaml', { query: '?raw', import: 'default', eager: true });

function load(lang: Lang): Translations {
  const list: { id: string; translation: string }[] = parse(files[`../../i18n/${lang}.yaml`]) ?? [];
  return Object.fromEntries(list.map(({ id, translation }) => [id, translation]));
}

const translations: Record<Lang, Translations> = { en: load('en'), de: load('de') };

export const labels: Record<Lang, string> = { en: 'English', de: 'Deutsch' };

/** Hugo's `i18n`: the language's string, else the English one, else an empty string. */
export function t(lang: Lang, key: string): string {
  return translations[lang][key] ?? translations.en[key] ?? '';
}

/** The translations an island receives as a prop, keyed by their i18n keys. */
export function messages<K extends string>(lang: Lang, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((key) => [key, t(lang, key)])) as Record<K, string>;
}

export { languagePrefix };
export const languages = languageList as Lang[];
export const locales = localeTable as Record<Lang, string>;

/** The site's language order, English first, as Hugo lists translations and hreflang alternates. */
export function byLanguage(a: Lang, b: Lang): number {
  return languages.indexOf(a) - languages.indexOf(b);
}

/** The path with the page number Hugo appends to a paginated list's URL. */
export function paginatedPath(path: string, pageNumber = 1): string {
  return pageNumber > 1 ? `${path.endsWith('/') ? path : `${path}/`}page/${pageNumber}/` : path;
}

export function absoluteUrl(path: string, site: URL): string {
  return new URL(path, site).href;
}

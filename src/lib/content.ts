import { getCollection, type CollectionEntry } from 'astro:content';
import { listed, published, rendered } from './publication.mjs';
import { applyCascade } from './content-files.mjs';
import { contentPathLookup } from './content-links.mjs';
import { pageIds, permalinkOf, splitId } from './permalinks.mjs';
import { sourceOf } from './dates';

export type Entry = CollectionEntry<'content'>;
export type Lang = 'en' | 'de';

export const entries: Entry[] = applyCascade(await getCollection('content'));
const byId = new Map(entries.map((entry) => [entry.id, entry]));

export const langOf = (entry: Entry) => splitId(entry.id).lang as Lang;
export const baseOf = (entry: Entry) => splitId(entry.id).base;
export const dirOf = (entry: Entry) => splitId(entry.id).dir;
export const isIndex = (entry: Entry) => baseOf(entry) === '_index';
export const isPublished = (entry: Entry) => published(entry.data);
export const isRendered = (entry: Entry) => rendered(entry.data);
export const isListed = (entry: Entry) => listed(entry.data);

/** The entry's URL path as written, the location its route file must produce. */
export function routePath(entry: Entry): string {
  return permalinkOf(entry.id, entry.data, sourceOf(entry));
}

/** Hugo's `.RelPermalink`: the URL path, percent-encoded. */
export function permalink(entry: Entry): string {
  return encodeURI(routePath(entry));
}

/** Each published entry's permalink, looked up by content path for Markdown links. */
export const contentLinks = contentPathLookup(
  // `isPublished` first: `permalink` throws on an undated draft post.
  entries.map((entry) => ({ id: entry.id, url: isPublished(entry) ? permalink(entry) : undefined })),
);

/** Hugo's `.Site.GetPage`: a page or section by its content path, in one language. */
export function getPage(path: string, lang: Lang): Entry | undefined {
  return pageIds(path, lang)
    .map((id) => byId.get(id))
    .find((entry) => entry && isPublished(entry));
}

/** An entry a page cannot render without, such as the one behind a fixed route; fails the build when the entry would not be rendered. */
export function pageEntry(id: string): Entry {
  const entry = byId.get(id);
  if (!entry) {
    throw new Error(`Content entry "${id}" does not exist`);
  }
  if (!isRendered(entry)) {
    throw new Error(`Content entry "${id}" is a draft, future-dated or not rendered, but a page requires it`);
  }
  return entry;
}

/** The section's direct, non-index pages in one language, as Hugo's `.RegularPages`. */
export function regularPages(dir: string, lang: Lang): Entry[] {
  return entries.filter((entry) => !isIndex(entry) && dirOf(entry) === dir && langOf(entry) === lang);
}

/** The direct subsection index pages of a section in one language. */
export function subsections(dir: string, lang: Lang): Entry[] {
  return entries.filter((entry) => isIndex(entry) && langOf(entry) === lang && dirOf(entry).replace(/\/[^/]+$/, '') === dir && dirOf(entry) !== dir);
}

function weightOf(entry: Entry): number {
  const weight = entry.data.weight;
  return typeof weight === 'number' && weight !== 0 ? weight : Number.MAX_SAFE_INTEGER;
}

function dateOf(entry: Entry): number {
  return entry.data.date ? new Date(entry.data.date).getTime() : 0;
}

/** Hugo's default page order: weight, then date (newest first), then title. */
export function byDefaultOrder(a: Entry, b: Entry): number {
  return weightOf(a) - weightOf(b) || dateOf(b) - dateOf(a) || String(a.data.title ?? '').localeCompare(String(b.data.title ?? ''));
}

export function byPrio(a: Entry, b: Entry): number {
  return Number(a.data.prio) - Number(b.data.prio);
}

/** Hugo's `.ByDate.Reverse`: newest first; pages of the same date in default order (by title). */
export function byDateDescending(a: Entry, b: Entry): number {
  return dateOf(b) - dateOf(a) || byDefaultOrder(a, b);
}

export function translationsOf(entry: Entry): Entry[] {
  const { dir, base } = splitId(entry.id);
  return entries.filter((other) => other !== entry && isRendered(other) && dirOf(other) === dir && baseOf(other) === base);
}

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { splitId } from './permalinks.mjs';

// Resolved from the working directory, because Astro bundles the modules that import this one.
const CONTENT_DIR = join(process.cwd(), 'content');

/**
 * Hugo's `cascade`: a section index hands its `cascade` values to every page below it,
 * for each key the page does not set itself; the nearest ancestor wins.
 */
export function applyCascade(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const entry of entries) {
    const { dir, base, lang } = splitId(entry.id);
    // Nearest first, ending at the language's home page.
    const ancestors = [...(dir ? dir.split('/').map((_, index, parts) => parts.slice(0, parts.length - index).join('/')) : []), ''];
    for (const ancestor of base === '_index' ? ancestors.slice(1) : ancestors) {
      const cascade = byId.get(ancestor ? `${ancestor}/_index.${lang}` : `_index.${lang}`)?.data.cascade;
      for (const [key, value] of Object.entries(cascade ?? {})) {
        entry.data[key] ??= value;
      }
    }
  }
  return entries;
}

/** The content id of a file below content/, e.g. `blog/2025-07-24-x.en`; undefined for any other file. */
export function contentIdOf(path) {
  const id = relative(CONTENT_DIR, path);
  return id.startsWith('..') || !id.endsWith('.md') ? undefined : id.split(sep).join('/').replace(/\.md$/, '');
}

let entries;

/**
 * Every content entry with its id, cascaded front matter and raw source, read straight from disk.
 * Unlike `getCollection`, it works outside Astro's content layer. The result is cached for the
 * process and never re-read, so it suits a build integration, not the dev server.
 */
export function readContentEntries() {
  entries ??= applyCascade(
    readdirSync(CONTENT_DIR, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile() && file.name.endsWith('.md'))
      .map((file) => {
        const path = join(file.parentPath, file.name);
        const source = readFileSync(path, 'utf8');
        return { id: contentIdOf(path), data: parseFrontmatter(source).frontmatter, source };
      }),
  );
  return entries;
}

import { existsSync } from 'node:fs';
import { mkdir, rename, rmdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readContentEntries } from '../lib/content-files.mjs';
import { outputFile } from './html-files.mjs';
import { languagePrefix, languages, locales, permalinkOf, splitId } from '../lib/permalinks.mjs';
import { rendered } from '../lib/publication.mjs';

// Sections whose first list page Hugo also serves at page/1/.
const PAGINATED_SECTIONS = [
  'blog',
  'guides',
  'comparisons',
  'compliance',
  'contact',
  'coop',
  'donate',
  'downloads',
  'presskit',
  'solutions',
  'success-stories',
  'supporter-cert',
];

function stub(target, lang) {
  return `<!doctype html><html lang=${locales[lang]}><head><title>${target}</title><link rel=canonical href=${target}><meta charset=utf-8><meta http-equiv=refresh content="0; url=${target}"></head></html>`;
}

async function writeStub(dir, site, { from, to, lang }) {
  const file = outputFile(dir, from);
  if (existsSync(file)) {
    throw new Error(`The redirect from ${from} would overwrite the page built there`);
  }
  if (!existsSync(outputFile(dir, to))) {
    throw new Error(`The redirect from ${from} points at ${to}, which the build did not produce`);
  }
  await mkdir(dirname(fileURLToPath(file)), { recursive: true });
  await writeFile(file, stub(new URL(to, site).href, lang));
}

/**
 * Writes Hugo's redirect stubs (front-matter aliases of rendered entries, `/en/`, section `page/1/`)
 * and moves the German 404 page to `/de/404.html`. A stub that would replace a built page or another
 * stub, or that points at a page the build did not produce, fails the build.
 */
export default function aliases() {
  let site;
  return {
    name: 'aliases',
    hooks: {
      'astro:config:done': ({ config }) => {
        site = config.site;
      },
      'astro:build:done': async ({ dir }) => {
        const redirects = [{ from: '/en/', to: '/', lang: 'en' }];
        for (const lang of languages) {
          for (const section of PAGINATED_SECTIONS) {
            const sectionPath = `${languagePrefix(lang)}/${section}/`;
            redirects.push({ from: `${sectionPath}page/1/`, to: sectionPath, lang });
          }
        }
        for (const { id, data, source } of readContentEntries()) {
          if (!data.aliases || !rendered(data)) {
            continue;
          }
          const { lang } = splitId(id);
          const to = permalinkOf(id, data, source);
          for (const alias of data.aliases) {
            const from = `${languagePrefix(lang)}/${alias.replace(/^\//, '')}`;
            redirects.push({ from, to, lang });
          }
        }
        const seen = new Map();
        for (const { from, to } of redirects) {
          const file = outputFile(dir, from).href;
          if (seen.has(file)) {
            throw new Error(`The redirect from ${from} is claimed for both ${seen.get(file)} and ${to}`);
          }
          seen.set(file, to);
        }
        await Promise.all(redirects.map((redirect) => writeStub(dir, site, redirect)));
        await rename(new URL('de/404/index.html', dir), new URL('de/404.html', dir));
        await rmdir(new URL('de/404/', dir));
      },
    },
  };
}

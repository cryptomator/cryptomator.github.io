import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { languages } from '../lib/permalinks.mjs';
import { outputFile } from './html-files.mjs';

const LOCATION = /<loc>([^<]*)<\/loc>/g;

/**
 * Fails the build when the sitemaps list a URL the build did not produce, or list one URL twice.
 * Either happens when an entry's `url:` or `slug:` moves it away from its route or onto another
 * page's URL, or when a new content file has no route file.
 */
export default function sitemapCheck() {
  return {
    name: 'sitemap-check',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const problems = [];
        const seen = new Set();
        for (const lang of languages) {
          const sitemap = await readFile(new URL(`${lang}/sitemap.xml`, dir), 'utf8');
          for (const [, location] of sitemap.matchAll(LOCATION)) {
            const url = location.replaceAll('&amp;', '&');
            if (seen.has(url)) {
              problems.push(`${url} (listed twice)`);
            }
            seen.add(url);
            if (!existsSync(outputFile(dir, new URL(url).pathname))) {
              problems.push(`${url} (not built)`);
            }
          }
        }
        if (problems.length) {
          throw new Error(`The sitemaps list pages the build did not produce:\n${problems.join('\n')}`);
        }
      },
    },
  };
}

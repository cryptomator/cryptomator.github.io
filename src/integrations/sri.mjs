import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlFiles } from './html-files.mjs';

const ASSET_TAG = /<(script|link)\b[^>]*>/g;
const SAME_ORIGIN = /\s(?:src|href)=["']?\/(?!\/)/;
const SAME_ORIGIN_URL = /\s(?:src|href)="(\/(?!\/)[^"?#]*)"/;

function isAssetTag(tagName, tag) {
  return tagName === 'script' || /\srel=["']?stylesheet\b/.test(tag);
}

/**
 * Adds a SHA-384 `integrity` attribute to every same-origin script and stylesheet, hashing the file
 * the build emitted for it. A same-origin script or stylesheet it cannot hash fails the build.
 */
export default function sri() {
  return {
    name: 'sri',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        const hashes = new Map();
        const integrityOf = async (path) => {
          if (!hashes.has(path)) {
            const bytes = await readFile(join(root, decodeURI(path)));
            hashes.set(path, `sha384-${createHash('sha384').update(bytes).digest('base64')}`);
          }
          return hashes.get(path);
        };
        for (const file of await htmlFiles(root)) {
          const html = await readFile(file, 'utf8');
          const replacements = [];
          for (const match of html.matchAll(ASSET_TAG)) {
            const [tag, tagName] = match;
            if (!isAssetTag(tagName, tag) || !SAME_ORIGIN.test(tag) || /\sintegrity=/.test(tag)) {
              continue;
            }
            const url = SAME_ORIGIN_URL.exec(tag)?.[1];
            if (!url) {
              throw new Error(`${file}: cannot add an integrity hash to ${tag}`);
            }
            const integrity = await integrityOf(url);
            replacements.push([tag, tag.replace(/^<(script|link)\b/, `$& integrity="${integrity}"`)]);
          }
          if (replacements.length) {
            let updated = html;
            for (const [tag, replacement] of replacements) {
              updated = updated.replace(tag, () => replacement);
            }
            await writeFile(file, updated);
          }
        }
      },
    },
  };
}

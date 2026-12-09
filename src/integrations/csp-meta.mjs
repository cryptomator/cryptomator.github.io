import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { htmlFiles } from './html-files.mjs';

const CSP_META = /<meta\s+http-equiv="content-security-policy"[^>]*>/i;
// Anchored to the start of the document, so a charset in a comment, before or inside the head, can never be taken for
// the real one: a page that does not open with its head's charset fails instead.
const HEAD_CHARSET = /^\s*(?:<!doctype html>\s*)?<html\b[^>]*>\s*<head\b[^>]*>\s*<meta\s+charset=[^>]*>/i;

/**
 * Moves the page's Content-Security-Policy `<meta>` directly after `<meta charset>`, so the policy
 * covers every preload, stylesheet and script in the head. A page with a script but no policy
 * fails, because nothing else enforces a script policy on it.
 */
export function placeCspMeta(html, file) {
  const csp = CSP_META.exec(html);
  if (!csp) {
    if (/<script\b/i.test(html)) {
      throw new Error(`${file}: contains a script but no Content-Security-Policy meta`);
    }
    return html;
  }
  const withoutCsp = html.slice(0, csp.index) + html.slice(csp.index + csp[0].length);
  const charset = HEAD_CHARSET.exec(withoutCsp);
  if (!charset) {
    throw new Error(`${file}: does not open its head with <meta charset>, which the Content-Security-Policy meta must follow`);
  }
  const end = charset.index + charset[0].length;
  return withoutCsp.slice(0, end) + csp[0] + withoutCsp.slice(end);
}

export default function cspMeta() {
  return {
    name: 'csp-meta',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        for (const file of await htmlFiles(fileURLToPath(dir))) {
          const html = await readFile(file, 'utf8');
          const updated = placeCspMeta(html, file);
          if (updated !== html) {
            await writeFile(file, updated);
          }
        }
      },
    },
  };
}

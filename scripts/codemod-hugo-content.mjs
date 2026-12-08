#!/usr/bin/env node
// Rewrites Hugo-only syntax in content/ into plain Markdown and HTML, for content merged
// from a branch that still builds with Hugo. Safe to run repeatedly.
//
// - `{{< extlink "url" "text" >}}` becomes an `<a class="text-link" target="_blank">`.
// - In posts with `math: true`, the inline math delimiters `\(` and `\)` are escaped, so
//   Markdown keeps their backslash for MathJax.
// - A front-matter-only `.html` entry is renamed to `.md`; an `.html` entry with a body is
//   listed, because its body has to move into a route by hand.

import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = fileURLToPath(new URL('../content/', import.meta.url));
// The text runs up to the last quote before `>}}`, so quotes inside it survive.
const EXTLINK = /\{\{<\s*extlink\s+"([^"]*)"\s+"(.*?)"\s*>\}\}/g;
// A standalone link's text may not run into a second shortcode on the same line.
const STANDALONE_EXTLINK = /^([ \t]*)\{\{<\s*extlink\s+"([^"]*)"\s+"((?:(?!>\}\}).)*?)"\s*>\}\}[ \t]*$/gm;
const MATH_DELIMITER = /(?<!\\)\\([()])/g;
const FRONT_MATTER_ONLY = /^---\n[\s\S]*?\n---\s*$/;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&#34;').replace(/'/g, '&#39;');
const anchor = (url) => `<a class="text-link" href="${url}" target="_blank" rel="noopener">`;

async function filesBelow(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
}

function rewrite(source) {
  // A link alone on its line stays a block, as Hugo renders it without a wrapping paragraph.
  let result = source.replace(STANDALONE_EXTLINK, (_, indent, url, text) => `${indent}${anchor(url)}\n${indent}${escapeHtml(text)}\n${indent}</a>`);
  result = result.replace(EXTLINK, (_, url, text) => `${anchor(url)}${text}</a>`);
  if (/^math:\s*true\s*$/m.test(result)) {
    result = result.replace(MATH_DELIMITER, '\\\\$1');
  }
  return result;
}

const changed = [];
const needsPort = [];
for (const path of await filesBelow(CONTENT)) {
  if (path.endsWith('.html')) {
    const source = await readFile(path, 'utf8');
    if (FRONT_MATTER_ONLY.test(source)) {
      const target = path.replace(/\.html$/, '.md');
      await rename(path, target);
      changed.push(target);
    } else {
      needsPort.push(path);
    }
  } else if (path.endsWith('.md')) {
    const source = await readFile(path, 'utf8');
    const result = rewrite(source);
    if (result !== source) {
      await writeFile(path, result);
      changed.push(path);
    }
  }
}

for (const path of changed) {
  console.log(`rewrote ${path}`);
}
for (const path of needsPort) {
  console.log(`port by hand: ${path} has a body; move it into its route and keep its front matter as .md`);
}

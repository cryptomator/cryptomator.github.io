import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { htmlFiles } from './html-files.mjs';

const BLOCK_TAGS =
  'address|article|aside|blockquote|body|caption|col|colgroup|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hgroup|hr|html|legend|li|main|menu|nav|ol|optgroup|option|p|section|summary|table|tbody|td|tfoot|th|thead|tr|ul';
// Whitespace right before or after a tag that opens or closes a block-level element.
// HTML whitespace only: `\s` would also take a non-breaking space, which is content.
const AROUND_BLOCK = new RegExp(`(<\\/?(?:${BLOCK_TAGS})\\b[^>]*>)[ \\t\\n\\r\\f]+|[ \\t\\n\\r\\f]+(?=<\\/?(?:${BLOCK_TAGS})\\b)`, 'gi');
// Elements whose content must stay byte for byte. An island's server-rendered markup must match
// what Vue renders when it hydrates, or Vue replaces the mismatched nodes.
const RAW = /(<(pre|textarea|script|style|astro-island)\b[\s\S]*?<\/\2>)/gi;

export function removeBlockWhitespace(html) {
  return html
    .split(RAW)
    .map((part, index) => (index % 3 === 0 ? part.replace(AROUND_BLOCK, '$1') : index % 3 === 1 ? part : ''))
    .join('');
}

/**
 * Drops the whitespace next to block-level tags, as Hugo's minifier did. Before an
 * inline-block such as a tooltip wrapper, that whitespace renders as a space.
 */
export default function blockWhitespace() {
  return {
    name: 'block-whitespace',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        for (const file of await htmlFiles(fileURLToPath(dir))) {
          const html = await readFile(file, 'utf8');
          const updated = removeBlockWhitespace(html);
          if (updated !== html) {
            await writeFile(file, updated);
          }
        }
      },
    },
  };
}

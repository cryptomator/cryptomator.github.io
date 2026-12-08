import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import type { Entry } from './content';
import { markdownOptions } from './markdown/options.mjs';
import { nameToEmoji } from 'gemoji';

const processor = await createMarkdownProcessor(markdownOptions);

const SINGLE_PARAGRAPH = /^<p>([\s\S]*)<\/p>$/;

function unwrapSingleParagraph(html: string): string {
  const trimmed = html.trim();
  const match = SINGLE_PARAGRAPH.exec(trimmed);
  return match && !match[1].includes('<p>') ? match[1] : trimmed;
}

/**
 * Hugo's `markdownify`: rendered Markdown, without the `<p>` around a single paragraph.
 * `page` is the page whose template renders it; its links resolve in that page's language.
 */
export async function markdownify(source: string | undefined, page: Entry): Promise<string> {
  if (!source) {
    return '';
  }
  const fileURL = pathToFileURL(resolve(page.filePath!));
  return unwrapSingleParagraph((await processor.render(source, { fileURL })).code);
}

/** Hugo's `emojify`: `:shortcode:` emoji replaced, nothing else rendered. */
export function emojify(source: string): string {
  return source.replace(/:([+\w-]+):/g, (shortcode, name: string) => nameToEmoji[name] ?? shortcode);
}

/** Hugo's `plainify`: the text of rendered HTML. */
export function plainify(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

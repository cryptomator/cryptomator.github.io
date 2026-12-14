import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { contentLinks, type Entry } from './content';
import { markdownOptions } from './markdown/options.mjs';
import { nameToEmoji } from 'gemoji';

const processor = await createMarkdownProcessor(markdownOptions(contentLinks));

const SINGLE_PARAGRAPH = /^<p>([\s\S]*)<\/p>$/;

function unwrapSingleParagraph(html: string): string {
  const trimmed = html.trim();
  const match = SINGLE_PARAGRAPH.exec(trimmed);
  return match && !match[1].includes('<p>') ? match[1] : trimmed;
}

// A direct render leaves a relative image without a `src` (only Astro's `render()` resolves it), so one fails the build.
async function renderMarkdown(source: string, entry: Entry): Promise<string> {
  const { code, metadata } = await processor.render(source, { fileURL: pathToFileURL(resolve(entry.filePath!)) });
  if (metadata.localImagePaths.length) {
    throw new Error(
      `Content entry "${entry.id}" links the relative image ${metadata.localImagePaths.join(', ')}; put the image under public/ and link it root-relative`,
    );
  }
  return code;
}

/** The entry's Markdown body as HTML. Not cached: its links depend on other entries. */
export function renderEntry(entry: Entry): Promise<string> {
  return renderMarkdown(entry.body ?? '', entry);
}

/**
 * Hugo's `markdownify`: rendered Markdown, without the `<p>` around a single paragraph.
 * `page` is the page whose template renders it; its links resolve in that page's language.
 */
export async function markdownify(source: string | undefined, page: Entry): Promise<string> {
  if (!source) {
    return '';
  }
  return unwrapSingleParagraph(await renderMarkdown(source, page));
}

/** Hugo's `emojify`: `:shortcode:` emoji replaced, nothing else rendered. */
export function emojify(source: string): string {
  return source.replace(/:([+\w-]+):/g, (shortcode, name: string) => nameToEmoji[name] ?? shortcode);
}

/** Hugo's `plainify`: the text of rendered HTML. */
export function plainify(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

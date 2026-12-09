import remarkGemoji from 'remark-gemoji';
import remarkSmartypants from 'remark-smartypants';
import remarkBlockAttributes from './block-attributes.mjs';
import rehypeCodeBlocks from './code-blocks.mjs';
import remarkGithubAlerts from './github-alerts.mjs';
import remarkPageLinks from './page-links.mjs';
import remarkRawAnchors from './raw-anchors.mjs';
import rehypeTaskLists from './task-lists.mjs';

// Astro runs its built-in smartypants before any plugin, which would curl the quotes
// remarkRawAnchors keeps literal, so the typographer runs here, after it, instead.
// Goldmark's typographer turns `--` into an en dash and leaves backticks alone.
/** @type {import('@astrojs/markdown-remark').AstroMarkdownOptions} */
export const markdownOptions = {
  syntaxHighlight: false,
  smartypants: false,
  remarkPlugins: [
    remarkBlockAttributes,
    remarkGemoji,
    remarkRawAnchors,
    remarkPageLinks,
    [remarkSmartypants, { dashes: 'oldschool', backticks: false }],
    remarkGithubAlerts,
  ],
  rehypePlugins: [rehypeCodeBlocks, rehypeTaskLists],
};

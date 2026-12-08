import { visit } from 'unist-util-visit';
import { htmlEscape } from '../escape.mjs';

const OPENING_ANCHOR = /^<a\s[^>]*>$/i;
const CLOSING_ANCHOR = /^<\/a>$/i;

function literal(node) {
  if (node.type === 'link') {
    return node.children.flatMap(literal);
  }
  if (node.type === 'text') {
    return [{ type: 'html', value: htmlEscape(node.value) }];
  }
  return [node];
}

/**
 * Keeps the text between an inline `<a …>` and its `</a>` literal: GFM would otherwise
 * autolink a URL there into a nested anchor, and the typographer would curl its quotes.
 */
export default function remarkRawAnchors() {
  return (tree) => {
    visit(tree, (node) => {
      if (!node.children) {
        return;
      }
      const children = [];
      let insideAnchor = false;
      for (const child of node.children) {
        if (child.type === 'html' && OPENING_ANCHOR.test(child.value.trim())) {
          insideAnchor = true;
          children.push(child);
        } else if (child.type === 'html' && CLOSING_ANCHOR.test(child.value.trim())) {
          insideAnchor = false;
          children.push(child);
        } else if (insideAnchor) {
          children.push(...literal(child));
        } else {
          children.push(child);
        }
      }
      node.children = children;
    });
  };
}

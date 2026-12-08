import { visit } from 'unist-util-visit';

/** Makes fenced code blocks keyboard-scrollable with `tabindex="0"`, as Hugo renders them. */
export default function rehypeCodeBlocks() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName === 'pre' && node.children.some((child) => child.type === 'element' && child.tagName === 'code')) {
        node.properties.tabIndex = 0;
      }
    });
  };
}

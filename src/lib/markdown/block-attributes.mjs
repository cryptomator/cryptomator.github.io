import { visit } from 'unist-util-visit';

const HEADING_ID = /\s*\{#([^\s}]+)\}\s*$/;
const TRAILING_ATTRIBUTES = /\n\{([^}\n]*)\}\s*$/;
// One Goldmark attribute: `#id`, `.class` or `name=value` (value bare or quoted).
const ATTRIBUTE = /\s*(?:#(\S+)|\.(\S+)|([A-Za-z_:][\w:.-]*)=(?:"([^"]*)"|'([^']*)'|([^\s"']+)))/y;

// The attributes of a `{…}` line, or undefined when it is not a valid attribute list,
// in which case Goldmark keeps the line as text.
function parseAttributes(source) {
  const attributes = { classes: [], id: undefined, type: undefined };
  ATTRIBUTE.lastIndex = 0;
  let end = 0;
  let match;
  while ((match = ATTRIBUTE.exec(source))) {
    end = ATTRIBUTE.lastIndex;
    const [, id, className, name, ...values] = match;
    if (id) {
      attributes.id = id;
    } else if (className) {
      attributes.classes.push(className);
    } else if (name === 'type') {
      attributes.type = values.find((value) => value !== undefined);
    }
  }
  return source.slice(end).trim() === '' ? attributes : undefined;
}

function hProperties(node) {
  node.data ??= {};
  node.data.hProperties ??= {};
  return node.data.hProperties;
}

// Removes a trailing `\n{…}` attribute line from a paragraph and returns its attributes.
function takeTrailingAttributes(paragraph) {
  const last = paragraph?.children?.at(-1);
  if (last?.type !== 'text') {
    return undefined;
  }
  const match = TRAILING_ATTRIBUTES.exec(last.value);
  if (!match) {
    return undefined;
  }
  const attributes = parseAttributes(match[1]);
  if (attributes) {
    last.value = last.value.slice(0, match.index);
  }
  return attributes;
}

function lastParagraphOf(list) {
  const item = list.children.at(-1);
  const paragraph = item?.children?.at(-1);
  return paragraph?.type === 'paragraph' ? paragraph : undefined;
}

/**
 * Applies Goldmark's block attribute syntax: `{#id}` after a heading's text, and a
 * `{.class #id type=…}` line directly below a paragraph or an ordered list. Only an
 * ordered list keeps `type`; below a paragraph it is dropped, as Goldmark drops it.
 */
export default function remarkBlockAttributes() {
  return (tree) => {
    visit(tree, (node) => {
      if (node.type === 'heading') {
        const last = node.children.at(-1);
        const match = last?.type === 'text' ? HEADING_ID.exec(last.value) : null;
        if (match) {
          last.value = last.value.slice(0, match.index);
          hProperties(node).id = match[1];
        }
      } else if (node.type === 'list') {
        const attributes = takeTrailingAttributes(lastParagraphOf(node));
        if (attributes) {
          const properties = hProperties(node);
          if (node.ordered && attributes.type) {
            properties.type = attributes.type;
          }
          if (attributes.classes.length) {
            properties.className = attributes.classes;
          }
        }
      } else if (node.type === 'paragraph') {
        const attributes = takeTrailingAttributes(node);
        if (attributes) {
          const properties = hProperties(node);
          if (attributes.classes.length) {
            properties.className = attributes.classes;
          }
          if (attributes.id) {
            properties.id = attributes.id;
          }
        }
      }
    });
  };
}

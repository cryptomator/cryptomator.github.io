import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { visit } from 'unist-util-visit';

const ALERT_MARKER = /^\[!([A-Za-z]+)\][ \t]*/;
const STYLESHEET = '<link rel="stylesheet" href="/css/vendors/admonitions.css" crossorigin="anonymous">';

const ICONS = {
  abstract: 'file-lines-solid.svg',
  caution: 'triangle-exclamation-solid.svg',
  code: 'code-solid.svg',
  conclusion: 'file-circle-check-solid.svg',
  danger: 'triangle-exclamation-solid.svg',
  error: 'circle-xmark-solid.svg',
  example: 'person-chalkboard-solid.svg',
  experiment: 'flask-solid.svg',
  goal: 'bullseye-solid.svg',
  idea: 'lightbulb-solid.svg',
  important: 'circle-exclamation-solid.svg',
  info: 'circle-info-solid.svg',
  memo: 'file-lines-solid.svg',
  note: 'file-pen-solid.svg',
  notify: 'bell-solid.svg',
  question: 'circle-question-solid.svg',
  quote: 'quote-right-solid.svg',
  success: 'circle-check-solid.svg',
  task: 'list-check-solid.svg',
  tip: 'lightbulb-solid.svg',
  warning: 'triangle-exclamation-solid.svg',
};

// Resolved from the project root: this module is also bundled into the build, where its own URL moves.
const asset = (name) => join(process.cwd(), 'src/lib/markdown/alerts', name);
const icon = (type) => readFileSync(asset(`icons/${ICONS[type]}`), 'utf8').trim();
const defaultTitles = {
  en: parse(readFileSync(asset('en.yaml'), 'utf8')).admonitions,
  de: parse(readFileSync(asset('de.yaml'), 'utf8')).admonitions,
};

const languageOf = (file) => (/\.de\.md$/.test(file.path ?? '') ? 'de' : 'en');

// Splits the first paragraph after the marker line, so `title` holds the rest of
// that line and `rest` the inline content of the following lines.
function splitTitle(paragraph) {
  const title = [];
  const rest = [];
  let inTitle = true;
  for (const child of paragraph.children) {
    if (inTitle && child.type === 'text' && child.value.includes('\n')) {
      const newline = child.value.indexOf('\n');
      title.push({ ...child, value: child.value.slice(0, newline) });
      rest.push({ ...child, value: child.value.slice(newline + 1) });
      inTitle = false;
    } else {
      (inTitle ? title : rest).push(child);
    }
  }
  return { title: title.filter((node) => node.type !== 'text' || node.value), rest };
}

function admonition(type, title, content) {
  return {
    type: 'admonition',
    data: { hName: 'div', hProperties: { className: ['admonition', type] } },
    children: [
      {
        type: 'admonitionHeader',
        data: { hName: 'div', hProperties: { className: ['admonition-header'] } },
        children: [
          { type: 'html', value: icon(type) },
          { type: 'admonitionTitle', data: { hName: 'span' }, children: title },
        ],
      },
      ...(content.length
        ? [{ type: 'admonitionContent', data: { hName: 'div', hProperties: { className: ['admonition-content'] } }, children: content }]
        : []),
    ],
  };
}

/**
 * Renders `> [!TYPE] title` blockquotes as the admonition boxes of the hugo-admonitions
 * theme, and links its stylesheet once, in front of the page's first alert.
 */
export default function remarkGithubAlerts() {
  return (tree, file) => {
    let stylesheetLinked = false;
    visit(tree, 'blockquote', (node, index, parent) => {
      const first = node.children[0];
      const marker = first?.type === 'paragraph' && first.children[0]?.type === 'text' ? ALERT_MARKER.exec(first.children[0].value) : null;
      if (!marker || parent === undefined || index === undefined) {
        return;
      }
      const alertType = marker[1].toLowerCase();
      const type = ICONS[alertType] ? alertType : 'note';
      first.children[0] = { ...first.children[0], value: first.children[0].value.slice(marker[0].length) };
      const { title, rest } = splitTitle(first);
      const content = rest.length ? [{ ...first, children: rest }, ...node.children.slice(1)] : node.children.slice(1);
      const titleNodes = title.length ? title : [{ type: 'text', value: defaultTitles[languageOf(file)][type] }];
      const replacement = [admonition(type, titleNodes, content)];
      if (!stylesheetLinked) {
        replacement.unshift({ type: 'html', value: STYLESHEET });
        stylesheetLinked = true;
      }
      parent.children.splice(index, 1, ...replacement);
      return index + replacement.length;
    });
  };
}

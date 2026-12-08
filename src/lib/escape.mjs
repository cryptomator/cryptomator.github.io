/** Hugo's `htmlEscape`. */
export function htmlEscape(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&#34;').replace(/'/g, '&#39;');
}

/** Escapes `&`, `<` and `>` for XML element content; in a double-quoted attribute it is safe only for an `encodeURI`d URL, which carries no `"`. */
export function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

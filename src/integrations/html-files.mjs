import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** The file the build emits for a URL path: `<path>` itself for a `.html` path, else `<path>/index.html`. */
export function outputFile(dir, path) {
  const relativePath = path.replace(/^\//, '');
  return new URL(path.endsWith('.html') ? relativePath : `${relativePath}${relativePath ? '/' : ''}index.html`, dir);
}

export async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile() && entry.name.endsWith('.html')).map((entry) => join(entry.parentPath, entry.name));
}

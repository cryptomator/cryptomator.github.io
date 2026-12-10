import { parse } from 'yaml';
import type { Lang } from './content';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- `data/` YAML and front matter carry no schema; each template reads the keys its file spells.
export type Data = any;

const files = import.meta.glob<string>(['../../data/**/*.yaml', '!../../data/params/**'], { query: '?raw', import: 'default', eager: true });

/** `hugo.Data.<path>`: `data/<path>.yaml`, else a `data/<path>/` folder of YAML files as a list ordered by file name, as Hugo ranges over a data folder. */
export function sharedData(path: string): Data {
  const source = files[`../../data/${path}.yaml`];
  if (source !== undefined) {
    return parse(source);
  }
  const prefix = `../../data/${path}/`;
  const folder = Object.keys(files).filter((file) => file.startsWith(prefix) && !file.slice(prefix.length).includes('/'));
  if (!folder.length) {
    throw new Error(`data/${path}.yaml is missing`);
  }
  return folder.sort().map((file) => parse(files[file]));
}

/** `hugo.Data.<lang>.<name>`. */
export function langData(lang: Lang, name: string): Data {
  return sharedData(`${lang}/${name}`);
}

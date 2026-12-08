import type { Entry } from './content';
import { readContentEntries } from './content-files.mjs';
import { dateParts } from './permalinks.mjs';

let sources: Map<string, string> | undefined;

/** The entry's raw file, front matter included. */
export function sourceOf(entry: Entry): string {
  sources ??= new Map(readContentEntries().map(({ id, source }: { id: string; source: string }) => [id, source]));
  const source = sources.get(entry.id);
  if (source === undefined) {
    throw new Error(`Content entry "${entry.id}" has no file`);
  }
  return source;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function datePartsOf(entry: Entry, key = 'date') {
  const parts = dateParts(sourceOf(entry), key);
  if (!parts) {
    throw new Error(`Content entry "${entry.id}" has no ${key}`);
  }
  return parts;
}

/** The front-matter date as Go's `Mon, 02 Jan 2006 15:04:05 -0700`, in the offset it was written with. */
export function rfc822Date(entry: Entry): string {
  const { year, month, day, hours, minutes, seconds, zone } = datePartsOf(entry);
  const offset = !zone || zone === 'Z' ? '+0000' : zone.replace(':', '');
  const weekday = DAYS[new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()];
  return `${weekday}, ${day} ${MONTHS[Number(month) - 1]} ${year} ${hours}:${minutes}:${seconds} ${offset}`;
}

/** The front-matter date as `2006-01-02`, in the offset it was written with. */
export function isoDay(entry: Entry): string {
  const { year, month, day } = datePartsOf(entry);
  return `${year}-${month}-${day}`;
}

/** A front-matter date as Hugo's sitemap writes it (`2006-01-02T15:04:05-07:00`), in the offset it was written with. */
export function isoDateTime(entry: Entry, key = 'date'): string {
  const { year, month, day, hours, minutes, seconds, zone } = datePartsOf(entry, key);
  const offset = !zone || zone === 'Z' ? '+00:00' : zone.length === 5 ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone;
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${offset}`;
}

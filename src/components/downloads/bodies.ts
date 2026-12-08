import type { Entry } from '@/lib/content';
import AndroidDe from './AndroidDe.astro';
import AndroidEn from './AndroidEn.astro';
import IosDe from './IosDe.astro';
import IosEn from './IosEn.astro';
import LinuxDe from './LinuxDe.astro';
import LinuxEn from './LinuxEn.astro';
import MacDe from './MacDe.astro';
import MacEn from './MacEn.astro';
import WinDe from './WinDe.astro';
import WinEn from './WinEn.astro';

/** The parked bodies of the content/downloads/*.html pages, by entry id. */
const bodies = {
  'downloads/android.en': AndroidEn,
  'downloads/android.de': AndroidDe,
  'downloads/ios.en': IosEn,
  'downloads/ios.de': IosDe,
  'downloads/linux.en': LinuxEn,
  'downloads/linux.de': LinuxDe,
  'downloads/mac.en': MacEn,
  'downloads/mac.de': MacDe,
  'downloads/win.en': WinEn,
  'downloads/win.de': WinDe,
};

/** Hugo's `.Content` of a download platform page. */
export function downloadBody(entry: Entry) {
  const body = bodies[entry.id as keyof typeof bodies];
  if (!body) {
    throw new Error(`No body component for content entry "${entry.id}"`);
  }
  return body;
}

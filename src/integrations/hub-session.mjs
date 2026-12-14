import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { htmlFiles } from './html-files.mjs';

// The islands that read a Hub billing session (`?session=`, a bearer credential) from the page URL.
const SESSION_ISLAND = /<astro-island\b[^>]*\scomponent-url="[^"]*\/(?:HubBilling|HubRegister)\.[^"/]*\.js"/;
const REFERRER_POLICY = /<meta name="referrer" content="strict-origin">/;
const UMAMI_TRACKER = /<script\b[^>]*\ssrc="[^"]*\/script\.js(?:[?#][^"]*)?"[^>]*>/;
const RECORDER = /<script\b[^>]*\ssrc="[^"]*\/recorder\.js(?:[?#][^"]*)?"/;

/**
 * Whether the page renders a session-reading island. Fails such a page when it lacks what `BaseLayout`'s
 * `hubSession` prop adds, so the session reaches neither analytics nor the next page's referrer.
 */
export function checkHubSession(html, file) {
  if (!SESSION_ISLAND.test(html)) {
    return false;
  }
  const problems = [
    !REFERRER_POLICY.test(html) && 'has no strict-origin referrer policy',
    !UMAMI_TRACKER.exec(html)?.[0].includes(' data-exclude-search="true"') && "has no data-exclude-search on umami's tracker",
    RECORDER.test(html) && 'loads recorder.js',
  ].filter(Boolean);
  if (problems.length) {
    throw new Error(`${file}: renders a Hub session island but ${problems.join(', ')}; its layout must pass hubSession to BaseLayout`);
  }
  return true;
}

export default function hubSession() {
  return {
    name: 'hub-session',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        let sessionPages = 0;
        for (const file of await htmlFiles(fileURLToPath(dir))) {
          if (checkHubSession(await readFile(file, 'utf8'), file)) {
            sessionPages++;
          }
        }
        // A renamed or wrapped island would otherwise leave nothing to check.
        if (!sessionPages) {
          throw new Error('No page renders a Hub session island; update SESSION_ISLAND in src/integrations/hub-session.mjs');
        }
      },
    },
  };
}

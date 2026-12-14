import { describe, expect, it } from 'vitest';
import { checkHubSession } from './hub-session.mjs';

const ISLAND = '<astro-island uid="a" component-url="/_astro/HubBilling.UDTSf3VR.js" component-export="default"></astro-island>';
const REFERRER = '<meta name="referrer" content="strict-origin">';
const UMAMI = '<script src="https://umami.skymatic.de/script.js" defer data-exclude-search="true"></script>';
const RECORDER = '<script src="https://umami.skymatic.de/recorder.js" defer></script>';

describe('checkHubSession', () => {
  it('accepts a session page with every protection', () => {
    expect(checkHubSession(`<head>${REFERRER}${UMAMI}</head><body>${ISLAND}</body>`, 'hub/billing/index.html')).toBe(true);
  });

  it('fails a session page without the protections, naming each', () => {
    const html = `<head><script src="https://umami.skymatic.de/script.js" defer></script>${RECORDER}</head><body>${ISLAND}</body>`;
    expect(() => checkHubSession(html, 'hub/billing/index.html')).toThrow(
      "hub/billing/index.html: renders a Hub session island but has no strict-origin referrer policy, has no data-exclude-search on umami's tracker, loads recorder.js",
    );
  });

  it('fails a session page whose data-exclude-search sits on another script', () => {
    const html = `<head>${REFERRER}<script src="/a.js" data-exclude-search="true"></script><script src="https://umami.skymatic.de/script.js" defer></script></head><body>${ISLAND}</body>`;
    expect(() => checkHubSession(html, 'hub/billing/index.html')).toThrow(/has no data-exclude-search on umami's tracker/);
  });

  it('fails a register page that loads the recorder, with a query', () => {
    const island = ISLAND.replace('HubBilling.UDTSf3VR', 'HubRegister.CPdgxWmP');
    const recorder = RECORDER.replace('recorder.js', 'recorder.js?v=1');
    expect(() => checkHubSession(`<head>${REFERRER}${UMAMI}${recorder}</head><body>${island}</body>`, 'hub/register/index.html')).toThrow(/loads recorder\.js/);
  });

  it('leaves a page without a session island alone', () => {
    expect(checkHubSession(`<head>${RECORDER}</head><body></body>`, 'pricing/index.html')).toBe(false);
  });
});

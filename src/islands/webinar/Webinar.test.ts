import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { fakeApi, settle } from '@/islands/hub-billing/fake-api.test-support';

const { default: Webinar } = await import('./Webinar.vue');

const m = new Proxy({}, { get: (_, key) => String(key) }) as Record<string, string>;

async function mount(webinar: object) {
  fakeApi({ 'GET /connect/contact/webinar/w1': { body: webinar } });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  createApp(Webinar, { apiBaseUrl: 'https://api.test', webinarId: 'w1', lang: 'en', m, successEmoji: '', altchaStrings: {}, workerUrl: '/worker.js' }).mount(
    root,
  );
  await settle();
  await nextTick();
  return [...root.querySelectorAll<HTMLElement>(':scope > div > section')];
}

describe('Webinar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers registration for a planned webinar that has no date, speaker or metadata yet', async () => {
    const [registration, fallback] = await mount({ name: 'Hub 101', status: 'Planned', language: 'en', dateStart: null, speaker: null, metadata: null });
    expect(registration.style.display).toBe('');
    expect(fallback.style.display).toBe('none');
  });

  it('offers the newsletter for a webinar that is not planned', async () => {
    const [registration, fallback] = await mount({
      name: 'Hub 101',
      status: 'Held',
      language: 'en',
      dateStart: '2020-01-01 10:00:00',
      speaker: null,
      metadata: null,
    });
    expect(registration.style.display).toBe('none');
    expect(fallback.style.display).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { createApp, createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { messages } from '@/lib/i18n';
import { ALTCHA_KEYS } from './altcha-strings';
import Captcha from './Captcha.vue';

async function stringsAttribute(lang: 'en' | 'de') {
  const html = await renderToString(
    createSSRApp({ render: () => h(Captcha, { challengeUrl: '/challenge', workerUrl: '/worker.js', strings: messages(lang, ALTCHA_KEYS) }) }),
  );
  const value = /strings="([^"]*)"/
    .exec(html)![1]
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
  return JSON.parse(value);
}

describe('Captcha', () => {
  it('passes the English strings under the widget keys', async () => {
    expect(await stringsAttribute('en')).toEqual({
      label: "I'm not a bot",
      error: 'Verification failed. Try again later.',
      expired: 'Verification expired. Try again.',
      verified: 'Verified!',
      verifying: 'Verifying…',
      waitAlert: 'Verifying… please wait.',
    });
  });

  it('passes the German strings under the widget keys', async () => {
    const strings = await stringsAttribute('de');
    expect(Object.keys(strings)).toEqual(['label', 'error', 'expired', 'verified', 'verifying', 'waitAlert']);
    expect(strings.label).toBe('Ich bin kein Bot');
  });

  it('leaves the widget its own auto default when it floats', async () => {
    const assigned: Record<string, unknown> = {};
    class WidgetStub extends HTMLElement {}
    for (const key of ['auto', 'floating']) {
      Object.defineProperty(WidgetStub.prototype, key, { set: (value) => (assigned[key] = value), configurable: true });
    }
    customElements.define('altcha-widget', WidgetStub);
    const mount = (auto?: string) => {
      const root = document.createElement('div');
      createApp({ render: () => h(Captcha, { challengeUrl: '/challenge', workerUrl: '/worker.js', strings: messages('en', ALTCHA_KEYS), auto }) }).mount(root);
    };
    mount();
    expect(assigned).toStrictEqual({ floating: 'auto' });
    mount('onload');
    expect(assigned).toStrictEqual({ floating: 'auto', auto: 'onload' });
  });
});

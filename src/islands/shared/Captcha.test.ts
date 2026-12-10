import { afterEach, describe, expect, it } from 'vitest';
import { createApp, h } from 'vue';
import { messages } from '@/lib/i18n';
import { ALTCHA_KEYS, altchaStrings } from './altcha-strings';
import Captcha from './Captcha.vue';

const assigned: Record<string, unknown> = {};
class WidgetStub extends HTMLElement {}
for (const key of ['auto', 'display']) {
  Object.defineProperty(WidgetStub.prototype, key, { set: (value) => (assigned[key] = value), configurable: true });
}
customElements.define('altcha-widget', WidgetStub);

const i18n: Record<string, Record<string, string>> = {};
globalThis.$altcha = {
  i18n: { get: (lang: string) => i18n[lang], set: (lang: string, strings: Record<string, string>) => (i18n[lang] = strings) },
} as unknown as typeof $altcha;

function mount(lang: 'en' | 'de', auto?: string) {
  createApp({ render: () => h(Captcha, { challengeUrl: '/challenge', strings: messages(lang, ALTCHA_KEYS), auto }) }).mount(document.createElement('div'));
}

afterEach(() => {
  for (const key of Object.keys(assigned)) delete assigned[key];
  for (const key of Object.keys(i18n)) delete i18n[key];
});

describe('Captcha', () => {
  it('maps the site strings onto the widget keys', () => {
    expect(altchaStrings(messages('en', ALTCHA_KEYS))).toEqual({
      label: "I'm not a bot",
      error: 'Verification failed. Try again later.',
      expired: 'Verification expired. Try again.',
      verified: 'Verified!',
      verifying: 'Verifying…',
      waitAlert: 'Verifying… please wait.',
    });
  });

  it('overrides the widget translation of the page language, keeping its other strings', async () => {
    document.documentElement.lang = 'de';
    i18n.de = { label: 'Ich bin kein Roboter', verificationRequired: 'Überprüfung erforderlich!' };
    mount('de');
    await customElements.whenDefined('altcha-widget');
    expect(i18n.de.label).toBe('Ich bin kein Bot');
    expect(i18n.de.verificationRequired).toBe('Überprüfung erforderlich!');
  });

  it('floats without an auto trigger, so the widget intercepts its form submit', () => {
    mount('en');
    expect(assigned).toStrictEqual({ display: 'floating' });
  });

  it('passes only the auto trigger when one is given', () => {
    mount('en', 'onload');
    expect(assigned).toStrictEqual({ auto: 'onload' });
  });
});

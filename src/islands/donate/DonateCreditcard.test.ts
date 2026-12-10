import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { loadScript } from '@/client/load-script';
import { fakeApi, settle } from '@/islands/hub-billing/fake-api.test-support';

const card = { mount: vi.fn(), focus: vi.fn(), on: vi.fn() };
const stripe = { elements: () => ({ create: () => card }), confirmCardPayment: vi.fn() };
vi.mock('@/client/load-script', () => ({
  loadScript: vi.fn(async () => {
    (window as unknown as { Stripe: () => typeof stripe }).Stripe = () => stripe;
  }),
}));

const { default: DonateCreditcard } = await import('./DonateCreditcard.vue');

class AltchaStub extends HTMLElement {
  reset = vi.fn();
  verify = vi.fn();
  getState = () => 'unverified';

  answer(state: string, payload?: string) {
    this.dispatchEvent(new CustomEvent('statechange', { detail: { state, payload } }));
  }
}
customElements.define('altcha-widget', AltchaStub);
// altcha creates its global before it defines the element; Captcha writes its strings there.
globalThis.$altcha = { i18n: { get: () => undefined, set: () => undefined } } as unknown as typeof $altcha;

const PREPARE = 'POST /donations/stripe/payments/prepare';
const RECURRING = 'POST /donations/stripe/subscriptions/checkout';
const m = new Proxy({}, { get: (_, key) => String(key) }) as Record<string, string>;

async function mount(routes: Parameters<typeof fakeApi>[0], href = 'https://cryptomator.org/donate/#creditcard') {
  vi.stubGlobal('location', { href });
  const api = fakeApi(routes);
  const root = document.createElement('div');
  root.id = 'app';
  document.body.replaceChildren(root);
  createApp(DonateCreditcard, {
    lang: 'en',
    apiBaseUrl: 'https://api.test',
    stripePk: 'pk_test',
    m,
    successMessage: 'thanks',
    altchaStrings: {},
  }).mount(root);
  await settle();
  document.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((checkbox) => checkbox.click());
  return api;
}

const forms = () => [...document.querySelectorAll('form')];

/** Loads Stripe through the card placeholder, completes the card and solves the captcha, then submits. */
async function payOnce() {
  document.querySelector<HTMLInputElement>('form input[type=text]')!.dispatchEvent(new Event('focus'));
  await settle();
  const onChange = card.on.mock.calls.find(([event]) => event === 'change')![1];
  onChange({ complete: true });
  forms()[0].querySelector<AltchaStub>('altcha-widget')!.answer('verified', 'solution');
  await nextTick();
  forms()[0].dispatchEvent(new Event('submit'));
  await settle();
  await nextTick();
}

const text = () => document.body.textContent!;
const [donationForms, confirmation] = [
  () => document.querySelector<HTMLElement>('#app > div > div:first-child')!,
  () => document.querySelector<HTMLElement>('#app > div > div:last-child')!,
];
const oneTimeBusy = () => forms()[0].querySelector<HTMLButtonElement>('button[type=submit]')!.querySelector('.fa-spin') !== null;

describe('DonateCreditcard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    card.on.mockClear();
    stripe.confirmCardPayment.mockReset();
  });

  it('confirms a one-time donation with the prepared payment', async () => {
    const api = await mount({ [PREPARE]: { body: { client_secret: 'secret' } } });
    stripe.confirmCardPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await payOnce();
    expect(Object.fromEntries(new URLSearchParams(api.callsTo('POST', '/donations/stripe/payments/prepare')[0].body))).toEqual({
      currency: 'EUR',
      amount: '30',
      captcha: 'solution',
    });
    expect(stripe.confirmCardPayment).toHaveBeenCalledWith('secret', { payment_method: { card } });
    expect(confirmation().style.display).toBe('');
    expect(confirmation().textContent).toContain('thanks');
    expect(donationForms().style.display).toBe('none');
  });

  it('frees the card field again when Stripe fails to load', async () => {
    await mount({});
    expect(confirmation().style.display).toBe('none');
    vi.mocked(loadScript).mockRejectedValueOnce(new Error('blocked'));
    const placeholder = document.querySelector<HTMLInputElement>('form input[type=text]')!;
    placeholder.dispatchEvent(new Event('focus'));
    await settle();
    await nextTick();
    expect(text()).toContain('Loading the card form failed. Please try again.');
    expect(placeholder.disabled).toBe(false);
    placeholder.dispatchEvent(new Event('focus'));
    await settle();
    await nextTick();
    expect(card.mount).toHaveBeenCalled();
    expect(text()).not.toContain('Loading the card form failed.');
  });

  it("shows Stripe's decline and lets the donor try again", async () => {
    await mount({ [PREPARE]: { body: { client_secret: 'secret' } } });
    stripe.confirmCardPayment.mockResolvedValue({ error: { message: 'Your card was declined.' } });
    await payOnce();
    expect(text()).toContain('Your card was declined.');
    expect(oneTimeBusy()).toBe(false);
  });

  it('shows a failed payment preparation instead of spinning', async () => {
    await mount({ [PREPARE]: { status: 400, body: { message: 'Invalid captcha.' } } });
    await payOnce();
    expect(stripe.confirmCardPayment).not.toHaveBeenCalled();
    expect(text()).toContain('Invalid captcha.');
    expect(oneTimeBusy()).toBe(false);
  });

  it('starts a monthly donation at Stripe Checkout, returning to the thanks page', async () => {
    const api = await mount({ [RECURRING]: { body: { url: 'https://checkout.stripe.test/session' } } }, 'https://cryptomator.org/donate/?ref=x#creditcard');
    forms()[1].querySelector<AltchaStub>('altcha-widget')!.answer('verified', 'solution');
    forms()[1].dispatchEvent(new Event('submit'));
    await settle();
    expect(Object.fromEntries(new URLSearchParams(api.callsTo('POST', '/donations/stripe/subscriptions/checkout')[0].body))).toEqual({
      amount: '30',
      currency: 'EUR',
      successUrl: 'https://cryptomator.org/donate/thanks',
      cancelUrl: 'https://cryptomator.org/donate/?ref=x#creditcard',
      locale: 'en',
      captcha: 'solution',
    });
    expect(location.href).toBe('https://checkout.stripe.test/session');
  });
});

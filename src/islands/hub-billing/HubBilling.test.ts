import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, createSSRApp, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { config, fakeApi, paddleStub, settle } from './fake-api.test-support';

vi.mock('@/client/paddle', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/paddle')>()),
  loadPaddleBilling: vi.fn(async () => paddleStub()),
  loadPaddleClassic: vi.fn(async () => paddleStub()),
}));

const { default: HubBilling } = await import('./HubBilling.vue');

let widgetsMountReady = true;

/** Stands in for altcha: methods appear once it has mounted, `load` follows. */
class AltchaStub extends HTMLElement {
  reset = vi.fn();
  verify = vi.fn();
  getState?: () => string;

  connectedCallback() {
    if (widgetsMountReady) {
      this.mount();
    }
  }

  mount() {
    this.getState = () => 'unverified';
    this.dispatchEvent(new Event('load'));
  }

  answer(state: string, payload?: string) {
    this.dispatchEvent(new CustomEvent('statechange', { detail: { state, payload } }));
  }
}
customElements.define('altcha-widget', AltchaStub);
// altcha creates its global before it defines the element; Captcha writes its strings there.
globalThis.$altcha = { i18n: { get: () => undefined, set: () => undefined } } as unknown as typeof $altcha;

const SESSION = 'GET /billing/session/s1';
const CHECKOUT = 'POST /billing/espocrm/checkout';
const context = { quantity_min: 3, quantity_max: 100, billing_details: null };
const m = new Proxy({}, { get: (_, key) => String(key) }) as Record<string, string>;

async function mount(routes: Parameters<typeof fakeApi>[0], search = '?session=s1') {
  vi.stubGlobal('location', { search, href: '' });
  const api = fakeApi(routes);
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  createApp(HubBilling, {
    lang: 'en',
    pageTitle: 'Billing',
    config,
    m,
    altchaStrings: {},
    euCountries: [{ code: 'DE', name: 'Germany' }],
    contactSalesUrl: '/contact-sales/',
  }).mount(root);
  await settle();
  await nextTick();
  return api;
}

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const byText = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent!.trim() === text)!;
const invoiceWidget = () => $<AltchaStub>('dialog altcha-widget');

async function onInvoiceDialog() {
  const api = await mount({
    [SESSION]: { body: { hubId: 'hub1', email: 'a@b.c', returnUrl: 'https://hub.test/app', tokenTransfer: 'session', billingId: null } },
    'GET /billing/hub-terms': { body: { self_service: true, managed: false } },
    'GET /billing/espocrm/checkout/context': { body: context },
    'GET /billing/espocrm/checkout/price': ({ url }) => ({
      body: { total: Number(url.searchParams.get('quantity')) * 10, currency: 'EUR', product_name: 'Hub', unit_price: 10, list_unit_price: 10 },
    }),
    [CHECKOUT]: { status: 200 },
  });
  byText('hub_billing_checkout_payment_method_invoice').click();
  await nextTick();
  byText('hub_billing_checkout_standard_submit').click();
  await settle();
  await nextTick();
  $<HTMLInputElement>('dialog input[type=checkbox]').click();
  Object.assign($<HTMLInputElement>('#invoice-account-name'), { value: 'ACME' }).dispatchEvent(new Event('input'));
  Object.assign($<HTMLInputElement>('#invoice-address-street'), { value: 'Main St 1' }).dispatchEvent(new Event('input'));
  Object.assign($<HTMLInputElement>('#invoice-address-postal-code'), { value: '12345' }).dispatchEvent(new Event('input'));
  Object.assign($<HTMLInputElement>('#invoice-address-city'), { value: 'Bonn' }).dispatchEvent(new Event('input'));
  Object.assign($<HTMLSelectElement>('#invoice-address-country'), { value: 'DE' }).dispatchEvent(new Event('change'));
  await nextTick();
  return api;
}

/** A customer managing the subscription the session is linked to. */
async function manage(subscription: object, terms: object = {}) {
  return mount({
    [SESSION]: { body: { hubId: 'hub1', email: 'a@b.c', returnUrl: 'https://hub.test/app', tokenTransfer: 'session', billingId: 'b1' } },
    'GET /billing/hub-terms': { body: { self_service: true, ...terms } },
    'GET /billing/espocrm/checkout/context': { body: context },
    'GET /billing/manage/subscription/hub1': {
      body: { processor: 'PADDLE', status: 'ACTIVE', seats: 7, current_period_end: '2030-01-01T12:00:00Z', ...subscription },
    },
    'GET /licenses/hub': { body: 'eyJ.license' },
  });
}

const buy = () => byText('hub_billing_checkout_invoice_submit');

describe('HubBilling', () => {
  beforeEach(() => {
    widgetsMountReady = true;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders the loading state on the server, with no other state or form control', async () => {
    const html = await renderToString(
      createSSRApp(HubBilling, {
        lang: 'en',
        pageTitle: 'Billing',
        config,
        m,
        altchaStrings: {},
        euCountries: [],
        contactSalesUrl: '/',
      }),
    );
    expect(html).toContain('hub_billing_loading_description');
    expect(html).not.toContain('hub_billing_missingparams_description');
    expect(html).not.toMatch(/<(input|button|select)\b/);
  });

  describe('invoice captcha', () => {
    it('solves a fresh challenge on Buy and checks out once it is verified', async () => {
      const api = await onInvoiceDialog();
      expect(buy().disabled).toBe(false);
      buy().click();
      expect(invoiceWidget().reset).toHaveBeenCalled();
      expect(invoiceWidget().verify).toHaveBeenCalled();
      invoiceWidget().answer('verified', 'solution');
      invoiceWidget().answer('verified', 'stale-solution');
      await settle();
      expect(api.callsTo('POST', '/billing/espocrm/checkout')).toHaveLength(1);
      expect(new URLSearchParams(api.callsTo('POST', '/billing/espocrm/checkout')[0].body).get('captcha')).toBe('solution');
    });

    it('buys nothing when the solve lands after the dialog was cancelled', async () => {
      const api = await onInvoiceDialog();
      buy().click();
      $<HTMLDialogElement>('dialog').close();
      await nextTick();
      invoiceWidget()?.answer('verified', 'late');
      await settle();
      expect(api.callsTo('POST', '/billing/espocrm/checkout')).toHaveLength(0);
    });

    it('buys nothing when a late solve follows a captcha error, until a new Buy', async () => {
      const api = await onInvoiceDialog();
      buy().click();
      invoiceWidget().answer('error');
      await nextTick();
      invoiceWidget().answer('verified', 'late');
      await settle();
      expect(api.callsTo('POST', '/billing/espocrm/checkout')).toHaveLength(0);
      buy().click();
      invoiceWidget().answer('verified', 'fresh');
      await settle();
      expect(api.callsTo('POST', '/billing/espocrm/checkout')).toHaveLength(1);
    });
  });

  describe('quoted quantity', () => {
    it('does not buy with the old quote when a typed quantity is committed with Enter', async () => {
      await onInvoiceDialog();
      const input = $<HTMLInputElement>('dialog input[type=number]');
      Object.assign(input, { value: '9' }).dispatchEvent(new Event('input'));
      await nextTick();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(invoiceWidget().verify).not.toHaveBeenCalled();
      expect(buy().disabled).toBe(true);
    });

    it('locks the seat controls while a purchase waits for its captcha, and buys the quoted quantity', async () => {
      const api = await onInvoiceDialog();
      buy().click();
      await nextTick();
      expect($<HTMLInputElement>('dialog input[type=number]').disabled).toBe(true);
      expect(byText('').disabled).toBe(true);
      invoiceWidget().answer('verified', 'solution');
      await settle();
      expect(new URLSearchParams(api.callsTo('POST', '/billing/espocrm/checkout')[0].body).get('quantity')).toBe('5');
    });
  });

  describe('dialogs', () => {
    it('clears the invoice dialog flag when the dialog closes natively', async () => {
      await onInvoiceDialog();
      $<HTMLDialogElement>('dialog').close();
      await nextTick();
      expect($<HTMLDialogElement>('dialog').open).toBe(false);
      byText('hub_billing_checkout_standard_submit').click();
      await settle();
      await nextTick();
      expect($<HTMLDialogElement>('dialog').open).toBe(true);
    });

    async function onChangeSeats() {
      await manage({});
      byText('hub_billing_manage_status_quantity_action').click();
      await nextTick();
      const input = $<HTMLInputElement>('dialog[aria-labelledby=change-seats-modal-title] input[type=number]');
      Object.assign(input, { value: '9' }).dispatchEvent(new Event('input'));
      await nextTick();
      return input;
    }

    it("restores the subscription's seats when the seat edit is cancelled", async () => {
      const input = await onChangeSeats();
      [...document.querySelectorAll<HTMLButtonElement>('dialog[aria-labelledby=change-seats-modal-title] button')]
        .find((button) => button.textContent!.trim() === 'modal_cancel')!
        .click();
      await nextTick();
      expect(input.value).toBe('7');
    });

    it.each([
      ['PADDLE_CLASSIC', true],
      ['PADDLE', false],
    ])('disables the seat change of a %s subscription with a scheduled pause: %s', async (processor, disabled) => {
      await manage({ processor, status: 'PAUSED' });
      expect(byText('hub_billing_manage_status_quantity_action').disabled).toBe(disabled);
    });

    it("restores the subscription's seats when the seat dialog closes natively", async () => {
      const input = await onChangeSeats();
      $<HTMLDialogElement>('dialog[aria-labelledby=change-seats-modal-title]').close();
      await nextTick();
      expect(input.value).toBe('7');
    });

    it.each(['restart', 'cancel'])('clears the %s dialog flag when the dialog closes natively', async (name) => {
      await manage({ status: 'PAUSED' });
      const dialog = $<HTMLDialogElement>(`dialog[aria-labelledby=${name}-modal-title]`);
      const action = byText(`hub_billing_manage_next_payment_${name}_action`);
      action.click();
      await nextTick();
      expect(dialog.open).toBe(true);
      dialog.close();
      await nextTick();
      action.click();
      await nextTick();
      expect(dialog.open).toBe(true);
    });

    it("opens a dialog without an earlier action's error", async () => {
      const api = await manage({ status: 'PAUSED' });
      api.routes['POST /billing/manage/subscription/hub1/cancel'] = { status: 502 };
      byText('hub_billing_manage_next_payment_cancel_action').click();
      await nextTick();
      const cancelDialog = $<HTMLDialogElement>('dialog[aria-labelledby=cancel-modal-title]');
      cancelDialog.querySelector<HTMLButtonElement>('.btn-hub')!.click();
      await settle();
      await nextTick();
      expect(cancelDialog.textContent).toContain('Canceling subscription failed.');
      byText('hub_billing_manage_cancel_subscription_keep_action').click();
      await nextTick();
      byText('hub_billing_manage_next_payment_restart_action').click();
      await nextTick();
      await nextTick();
      expect($('dialog[aria-labelledby=restart-modal-title]').textContent).not.toContain('Canceling subscription failed.');
    });
  });

  describe('cancellation', () => {
    const DIALOG = 'dialog[aria-labelledby=cancel-modal-title]';

    it.each([
      ['PADDLE_CLASSIC', true, ['data_deletion_description', 'final_warning']],
      ['PADDLE_CLASSIC', false, ['final_warning']],
      ['PADDLE', true, ['data_deletion_description']],
      ['PADDLE', false, []],
    ])('tells a %s customer with managed: %s what the cancellation does', async (processor, managed, lines) => {
      await manage({ processor }, { managed });
      byText('hub_billing_manage_next_payment_cancel_action').click();
      await nextTick();
      expect($<HTMLDialogElement>(DIALOG).open).toBe(true);
      expect([...document.querySelectorAll(`${DIALOG} .font-p`)].map((line) => line.textContent!.trim())).toEqual(
        ['access_end_description', ...lines, 'confirmation_mail_description'].map((key) => `hub_billing_manage_cancel_subscription_${key}`),
      );
    });

    it('offers to resume or to cancel a subscription with a scheduled pause', async () => {
      await manage({ status: 'PAUSED' });
      expect(byText('hub_billing_manage_next_payment_restart_action')).toBeDefined();
      expect(byText('hub_billing_manage_next_payment_cancel_action')).toBeDefined();
    });

    it('offers no cancellation of an invoice-billed subscription', async () => {
      await manage({ processor: 'ESPOCRM' });
      expect($('dl').textContent).not.toContain('hub_billing_manage_next_payment_cancel_action');
    });

    it.each([
      [true, 'hub_billing_manage_access_ends_data_deletion_description'],
      [false, 'hub_billing_manage_access_ends_no_renewal_description'],
    ])('shows when access to a cancelled Hub with managed: %s ends, and no action', async (managed, description) => {
      await manage({ status: 'CANCELLED' }, { managed });
      const cards = $('dl');
      for (const text of ['hub_billing_manage_status_cancelled', 'hub_billing_manage_access_ends_title', '1/1/2030', description]) {
        expect(cards.textContent).toContain(text);
      }
      expect(cards.textContent).not.toContain('hub_billing_manage_next_payment');
      expect(cards.querySelectorAll('button')).toHaveLength(0);
    });
  });

  it('keeps invoice Buy disabled until the invoice captcha has loaded', async () => {
    widgetsMountReady = false;
    await onInvoiceDialog();
    const buy = byText('hub_billing_checkout_invoice_submit');
    expect(buy.disabled).toBe(true);
    invoiceWidget().mount();
    await nextTick();
    expect(buy.disabled).toBe(false);
  });

  it('keeps a floating-captcha submit disabled until the widget has loaded', async () => {
    widgetsMountReady = false;
    await mount({ 'GET /billing/customers/by-hub-id/hub1': { status: 404 } }, '?hub_id=hub1&return_url=https://hub.test/app');
    $<AltchaStub>('altcha-widget').answer('verified', 'lookup-solution');
    await settle();
    await nextTick();
    const submit = $<HTMLButtonElement>('button[type=submit]');
    expect(submit.disabled).toBe(true);
    $<AltchaStub>('form > div altcha-widget:not([auto])').mount();
    await nextTick();
    expect(submit.disabled).toBe(false);
  });
});

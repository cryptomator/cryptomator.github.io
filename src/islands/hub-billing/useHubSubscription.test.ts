import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { config, fakeApi, paddleStub, settle } from './fake-api.test-support';

const paddle = paddleStub();
vi.mock('@/client/paddle', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/paddle')>()),
  loadPaddleBilling: vi.fn(async () => paddle),
  loadPaddleClassic: vi.fn(async () => paddle),
}));

const { loadPaddleBilling } = await import('@/client/paddle');
const { useHubSubscription, BILLING_LINK_POLL_ATTEMPTS, BILLING_LINK_POLL_DELAY_MS, INVOICE_PRICE_DEBOUNCE_MS } = await import('./useHubSubscription');

const TERMS = 'GET /billing/hub-terms';
const CONTEXT = 'GET /billing/espocrm/checkout/context';
const SESSION = 'GET /billing/session/s1';
const SUBSCRIPTION = 'GET /billing/manage/subscription/hub1';
const LICENSE = 'GET /licenses/hub';
const PRICE = 'GET /billing/espocrm/checkout/price';

const context = { quantity_min: 3, quantity_max: 100, billing_details: null };
const subscription = { processor: 'PADDLE', status: 'ACTIVE', seats: 7, current_period_end: '2030-01-01T00:00:00Z' };

/** The verified session s1, linked to the given billing (null: unlinked). */
const session = (billingId: string | null) => ({
  body: { hubId: 'hub1', email: 'a@b.c', returnUrl: 'https://hub.test/app', tokenTransfer: 'session', billingId },
});

function setup() {
  const form = document.createElement('form');
  const invoiceCaptcha = { reset: vi.fn(), verify: vi.fn() };
  const hub = useHubSubscription(config, { form: ref(form), cardCaptcha: ref(null), invoiceCaptcha: ref(invoiceCaptcha) });
  return { hub, data: hub.data, invoiceCaptcha };
}

async function start(query: string) {
  const subject = setup();
  subject.hub.start(new URLSearchParams(query));
  await settle();
  return subject;
}

/** A customer on the invoice dialog with a quote for the clamped quantity. */
async function onInvoiceDialog(api: ReturnType<typeof fakeApi>) {
  api.routes[SESSION] = session(null);
  api.routes[TERMS] = { body: { self_service: true, managed: false, seats: null } };
  api.routes[CONTEXT] = { body: context };
  api.routes[PRICE] = ({ url }) => ({
    body: { total: Number(url.searchParams.get('quantity')) * 10, currency: 'EUR', product_name: 'Hub', unit_price: 10, list_unit_price: 10 },
  });
  const subject = await start('session=s1');
  subject.data.paymentMethod = 'invoice';
  subject.hub.openInvoiceCheckoutModal();
  await settle();
  return subject;
}

/** Pays a card checkout through to Paddle's checkout.completed event. */
async function payByCard(api: ReturnType<typeof fakeApi>) {
  api.routes[TERMS] = { body: { self_service: true, managed: false } };
  api.routes[CONTEXT] = { body: context };
  api.routes['POST /billing/paddle/checkout'] = { body: { transaction_id: 'txn_1' } };
  const subject = await start('session=s1');
  expect(subject.data.state).toBe('NEW_CUSTOMER');
  subject.data.cardCaptcha = 'card-solution';
  subject.hub.checkout('en');
  await settle();
  const { eventCallback } = vi.mocked(loadPaddleBilling).mock.calls.at(-1)![0];
  const emit = (name: string) => eventCallback!({ name } as Parameters<NonNullable<typeof eventCallback>>[0]);
  emit('checkout.completed');
  await settle();
  return { ...subject, emit };
}

describe('useHubSubscription', () => {
  let href: string;

  beforeEach(() => {
    href = '';
    vi.stubGlobal('location', {
      get href() {
        return href;
      },
      set href(value: string) {
        href = value;
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('bootstrap', () => {
    it('asks for the Hub when the URL carries nothing', async () => {
      fakeApi({});
      expect((await start('')).data.state).toBe('MISSING_PARAMS');
    });

    it('asks a Hub without a session to request a confirmation link', async () => {
      fakeApi({});
      const { data } = await start('hub_id=hub1&return_url=https://hub.test/app');
      expect(data.state).toBe('CREATE_SESSION');
      expect(data.tokenTransfer).toBe('queryParam');
    });

    it('takes the hub id from an old license', async () => {
      fakeApi({});
      const jwt = `x.${btoa(JSON.stringify({ jti: 'hub-from-license' }))}.y`;
      const { data } = await start(`oldLicense=${jwt}&return_url=https://hub.test/app`);
      expect(data.hubId).toBe('hub-from-license');
    });

    it('manages a session linked to a billing', async () => {
      const api = fakeApi({
        [SESSION]: session('b1'),
        [TERMS]: { body: { self_service: true, managed: true } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { body: subscription },
        [LICENSE]: { body: 'eyJ.license' },
      });
      const { data } = await start('session=s1');
      expect(data.state).toBe('EXISTING_CUSTOMER');
      expect(data.quantity).toBe(7);
      expect(data.token).toBe('eyJ.license');
      expect(api.callsTo('GET', '/billing/manage/subscription/hub1')).toHaveLength(1);
    });

    it('sends an unlinked session to checkout', async () => {
      fakeApi({
        [SESSION]: session(null),
        [TERMS]: { body: { self_service: true, managed: false } },
        [CONTEXT]: { body: context },
      });
      const { data } = await start('session=s1');
      expect(data.state).toBe('NEW_CUSTOMER');
      expect(data.yearlyPlanPrice).toEqual({ netAmount: 10, grossAmount: expect.closeTo(11.9), currency: 'EUR' });
      expect(data.savingsPercent).toBe(17);
    });
  });

  describe('customer lookup', () => {
    async function lookup(answer: { status?: number; body?: unknown }) {
      const api = fakeApi({ 'GET /billing/customers/by-hub-id/hub1': answer });
      const subject = await start('hub_id=hub1&return_url=https://hub.test/app');
      subject.data.captcha = 'solution';
      subject.hub.lookupCustomer();
      await settle();
      expect(api.calls[0].url.searchParams.get('captcha')).toBe('solution');
      return subject.data;
    }

    it('shows where a known Hub gets its link', async () => {
      const data = await lookup({ body: { email: 'a***@b.c' } });
      expect(data).toMatchObject({ lookupDone: true, needsEmail: false, redactedEmail: 'a***@b.c', errorMessage: '' });
    });

    it('asks an unknown Hub for an email', async () => {
      const data = await lookup({ status: 404 });
      expect(data).toMatchObject({ lookupDone: true, needsEmail: true, redactedEmail: null, errorMessage: '' });
    });

    it('falls back to manual entry and keeps the error on another failure', async () => {
      const data = await lookup({ status: 500 });
      expect(data).toMatchObject({ lookupDone: true, needsEmail: true, errorMessage: 'Looking up your subscription failed.' });
    });
  });

  describe('failure parity', () => {
    it('shows an expired link for an unknown session', async () => {
      fakeApi({ [SESSION]: { status: 404 } });
      expect((await start('session=s1')).data.state).toBe('LINK_EXPIRED');
    });

    it('lets a Hub request a new link when the session fails otherwise', async () => {
      fakeApi({ [SESSION]: { status: 500 } });
      const { data } = await start('session=s1&hub_id=hub1');
      expect(data).toMatchObject({ state: 'CREATE_SESSION', errorMessage: 'Loading billing session failed.', inProgress: false });
    });

    it('asks for the Hub when the session fails without one', async () => {
      fakeApi({ [SESSION]: { status: 500 } });
      expect((await start('session=s1')).data.state).toBe('MISSING_PARAMS');
    });

    it.each([
      [401, 'CREATE_SESSION', ''],
      [500, 'LOAD_FAILED', 'Loading subscription failed.'],
    ])('answers a subscription %i with %s', async (status, state, errorMessage) => {
      fakeApi({
        [SESSION]: session('b1'),
        [TERMS]: { body: { self_service: true } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { status },
      });
      const { data } = await start('session=s1');
      expect(data).toMatchObject({ state, errorMessage, inProgress: false });
    });

    it('falls back to checkout when the subscription is gone and the Hub can take a license', async () => {
      const api = fakeApi({
        [SESSION]: session('b1'),
        [TERMS]: { body: { self_service: true } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { status: 404 },
      });
      const { data } = await start('session=s1');
      expect(data.state).toBe('NEW_CUSTOMER');
      expect(api.callsTo('GET', '/billing/hub-terms')).toHaveLength(2);
    });

    it('asks for the Hub when the subscription is gone and no return URL is known', async () => {
      fakeApi({
        [SESSION]: { body: { hubId: 'hub1', email: 'a@b.c', returnUrl: null, tokenTransfer: 'session', billingId: 'b1' } },
        [TERMS]: { body: { self_service: true } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { status: 404 },
      });
      expect((await start('session=s1')).data.state).toBe('MISSING_PARAMS');
    });

    it('sends a manage request answered 401 to request a new link', async () => {
      const api = fakeApi({
        [SESSION]: session('b1'),
        [TERMS]: { body: { self_service: true } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { body: subscription },
        [LICENSE]: { body: 'eyJ.license' },
        'POST /billing/manage/subscription/hub1/resume': { status: 401 },
      });
      const { hub, data } = await start('session=s1');
      hub.restart();
      await settle();
      expect(data).toMatchObject({ state: 'CREATE_SESSION', errorMessage: 'Updating subscription failed.', inProgress: false });
      expect(api.callsTo('POST', '/billing/manage/subscription/hub1/resume')[0]).toBeDefined();
    });

    it('stays on the page when a paid checkout is not linked to a new billing in time, and checks the link again on retry', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const api = fakeApi({ [SESSION]: session(null), [LICENSE]: { body: 'eyJ.license' } });
      const sessionReads = () => api.callsTo('GET', '/billing/session/s1').length;
      const { hub, data } = await payByCard(api);
      const readsBeforePayment = sessionReads() - 1;
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS * BILLING_LINK_POLL_ATTEMPTS);
      await settle();
      expect(sessionReads()).toBe(readsBeforePayment + BILLING_LINK_POLL_ATTEMPTS);
      expect(data).toMatchObject({
        state: 'CHECKOUT_SUCCESS',
        token: null,
        needsTokenRefresh: false,
        inProgress: false,
        errorMessage: 'Refreshing license failed.',
      });
      expect(api.callsTo('GET', '/licenses/hub')).toHaveLength(0);
      expect(href).toBe('');
      hub.retryLicense();
      await settle();
      expect(sessionReads()).toBe(readsBeforePayment + BILLING_LINK_POLL_ATTEMPTS + 1);
      expect(api.callsTo('GET', '/licenses/hub')).toHaveLength(0);
      expect(href).toBe('');
      api.routes[SESSION] = session('b1');
      hub.retryLicense();
      await settle();
      expect(data).toMatchObject({ token: 'eyJ.license', errorMessage: '', billingLinkMissing: false });
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it('keeps waiting for the new billing through a failed session read', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const api = fakeApi({ [SESSION]: session(null), [LICENSE]: { body: 'eyJ.license' } });
      await payByCard(api);
      api.routes[SESSION] = { status: 503 };
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS);
      api.routes[SESSION] = session('b1');
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS);
      await settle();
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it('clears the invoice quote when the price fails', async () => {
      const api = fakeApi({});
      const { hub, data } = await onInvoiceDialog(api);
      expect(data.invoicePrice).not.toBeNull();
      api.routes[PRICE] = { status: 500 };
      hub.loadInvoicePrice();
      await settle();
      expect(data).toMatchObject({ invoicePrice: null, invoicePriceQuantity: null, invoicePriceError: true, invoicePriceLoading: false });
    });
  });

  describe('token transfer', () => {
    it('returns the license in the query to a legacy Hub', async () => {
      fakeApi({});
      const { hub, data } = setup();
      Object.assign(data, { returnUrl: 'https://hub.test/app/?x=1', tokenTransfer: 'queryParam', token: 'eyJ.a+b' });
      hub.transferTokenToHub();
      expect(href).toBe('https://hub.test/app/?x=1&token=eyJ.a%2Bb');
    });

    it('returns the session to a Hub that resolves the license itself', async () => {
      fakeApi({});
      const { hub, data } = setup();
      Object.assign(data, { returnUrl: 'https://hub.test/app/', tokenTransfer: 'session', session: 's1' });
      hub.transferTokenToHub();
      expect(href).toBe('https://hub.test/app/?session=s1');
    });

    it('links the card checkout and opens Paddle with its transaction', async () => {
      const api = fakeApi({
        [SESSION]: session(null),
        [TERMS]: { body: { self_service: true, managed: true } },
        [CONTEXT]: { body: context },
        'POST /billing/paddle/checkout': { body: { transaction_id: 'txn_1' } },
      });
      const { hub, data } = await start('session=s1');
      data.cardCaptcha = 'card-solution';
      data.billingInterval = 'monthly';
      hub.checkout('de');
      await settle();
      expect(new URLSearchParams(api.callsTo('POST', '/billing/paddle/checkout')[0].body)).toEqual(
        new URLSearchParams({ captcha: 'card-solution', hub_id: 'hub1', price_id: 'pri_m_m', quantity: '5', session: 's1' }),
      );
      expect(paddle.Checkout.open).toHaveBeenCalledWith({
        settings: { locale: 'de', allowLogout: false },
        transactionId: 'txn_1',
        customer: { email: 'a@b.c' },
      });
    });

    it("returns a paid card checkout's license to the Hub once the session is linked to its billing", async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let sessionReads = 0;
      const api = fakeApi({ [SESSION]: () => session(++sessionReads < 4 ? null : 'b1'), [LICENSE]: { body: 'eyJ.license' } });
      const { data, emit } = await payByCard(api);
      expect(data).toMatchObject({ state: 'CHECKOUT_SUCCESS', needsTokenRefresh: true });
      emit('checkout.closed');
      expect(data.inProgress).toBe(true);
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS * 2);
      await settle();
      expect(sessionReads).toBe(4);
      expect(api.callsTo('GET', '/licenses/hub')).toHaveLength(1);
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it("waits for a returning customer's new license while the earlier billing still answers, as in its grace period or on Community Edition", async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let linked = false;
      const api = fakeApi({
        [SESSION]: () => session(linked ? 'b-new' : 'b-old'),
        [LICENSE]: () => ({ body: linked ? 'eyJ.new' : 'eyJ.old' }),
      });
      await payByCard(api);
      expect(href).toBe('');
      linked = true;
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS);
      await settle();
      expect(api.callsTo('GET', '/licenses/hub')).toHaveLength(1);
      expect(href).toBe('https://hub.test/app?session=s1');
    });
  });

  describe('invoice price debounce', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    it('asks once, for the final quantity, after a burst of changes', async () => {
      const api = fakeApi({});
      const { hub, data } = await onInvoiceDialog(api);
      const before = api.callsTo('GET', '/billing/espocrm/checkout/price').length;
      for (let i = 0; i < 5; i++) {
        hub.changeInvoiceQuantity(1);
        await vi.advanceTimersByTimeAsync(40);
      }
      expect(data.invoicePriceLoading).toBe(true);
      expect(api.callsTo('GET', '/billing/espocrm/checkout/price')).toHaveLength(before);
      await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
      await settle();
      const requests = api.callsTo('GET', '/billing/espocrm/checkout/price');
      expect(requests).toHaveLength(before + 1);
      expect(requests.at(-1)!.url.searchParams.get('quantity')).toBe('10');
      expect(data).toMatchObject({ invoicePriceQuantity: 10, invoicePriceLoading: false });
    });

    it('ignores a response for an earlier quantity that lands in the quiet window', async () => {
      const api = fakeApi({});
      const { hub, data } = await onInvoiceDialog(api);
      let answerFive!: () => void;
      api.routes[PRICE] = ({ url }) =>
        url.searchParams.get('quantity') === '6'
          ? new Promise(
              (resolve) => (answerFive = () => resolve({ body: { total: 60, currency: 'EUR', product_name: 'Hub', unit_price: 10, list_unit_price: 10 } })),
            )
          : { body: { total: 70, currency: 'EUR', product_name: 'Hub', unit_price: 10, list_unit_price: 10 } };
      hub.changeInvoiceQuantity(1);
      await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
      hub.changeInvoiceQuantity(1);
      answerFive();
      await settle();
      expect(data).toMatchObject({ invoicePriceLoading: true, invoicePriceQuantity: 5 });
      await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
      await settle();
      expect(data).toMatchObject({ invoicePriceLoading: false, invoicePriceQuantity: 7, invoicePrice: { total: 70 } });
    });

    it('asks again after a pause longer than the debounce', async () => {
      const api = fakeApi({});
      const { hub } = await onInvoiceDialog(api);
      const before = api.callsTo('GET', '/billing/espocrm/checkout/price').length;
      hub.changeInvoiceQuantity(1);
      await vi.advanceTimersByTimeAsync(300);
      hub.changeInvoiceQuantity(1);
      await vi.advanceTimersByTimeAsync(300);
      expect(api.callsTo('GET', '/billing/espocrm/checkout/price')).toHaveLength(before + 2);
    });

    it.each([['reopening the dialog'], ['retrying']])('asks once when %s follows a change', async (action) => {
      const api = fakeApi({});
      const { hub } = await onInvoiceDialog(api);
      const before = api.callsTo('GET', '/billing/espocrm/checkout/price').length;
      hub.changeInvoiceQuantity(1);
      await vi.advanceTimersByTimeAsync(100);
      if (action === 'retrying') {
        hub.loadInvoicePrice();
      } else {
        hub.onInvoiceCheckoutModalClosed();
        hub.openInvoiceCheckoutModal();
      }
      await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS * 2);
      expect(api.callsTo('GET', '/billing/espocrm/checkout/price')).toHaveLength(before + 1);
    });

    it('buys the quoted quantity', async () => {
      const api = fakeApi({ 'POST /billing/espocrm/checkout': { status: 200 } });
      const { hub, data, invoiceCaptcha } = await onInvoiceDialog(api);
      hub.startInvoiceCheckout();
      expect(invoiceCaptcha.reset).toHaveBeenCalled();
      expect(invoiceCaptcha.verify).toHaveBeenCalled();
      data.invoiceCaptcha = 'invoice-solution';
      hub.onInvoiceCaptchaVerified();
      await settle();
      expect(new URLSearchParams(api.callsTo('POST', '/billing/espocrm/checkout')[0].body).get('quantity')).toBe('5');
    });

    describe('committing the seat field', () => {
      const priceCalls = (api: ReturnType<typeof fakeApi>) =>
        api.callsTo('GET', '/billing/espocrm/checkout/price').map((call) => call.url.searchParams.get('quantity'));

      /** Types a quantity into the field, as its input event does. */
      function type(subject: Awaited<ReturnType<typeof onInvoiceDialog>>, quantity: number | string) {
        subject.data.quantity = quantity;
        subject.hub.onInvoiceQuantityChanged();
      }

      /** Commits the field, as its change event does on blur. */
      const commit = (subject: Awaited<ReturnType<typeof onInvoiceDialog>>) => subject.hub.setInvoiceQuantity(parseInt(String(subject.data.quantity), 10));

      it('keeps a settled quote for the quantity it holds', async () => {
        const api = fakeApi({});
        const subject = await onInvoiceDialog(api);
        type(subject, 6);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        await settle();
        commit(subject);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        await settle();
        expect(priceCalls(api).slice(1)).toEqual(['6']);
        expect(subject.data).toMatchObject({ invoicePriceQuantity: 6, invoicePriceLoading: false });
      });

      it('keeps the pending quote when it commits before the quiet window ends', async () => {
        const api = fakeApi({});
        const subject = await onInvoiceDialog(api);
        type(subject, 6);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS - 50);
        commit(subject);
        await vi.advanceTimersByTimeAsync(50);
        await settle();
        expect(priceCalls(api).slice(1)).toEqual(['6']);
        expect(subject.data).toMatchObject({ invoicePriceQuantity: 6, invoicePriceLoading: false });
      });

      it('keeps the quote in flight when it commits before the answer', async () => {
        const api = fakeApi({});
        const subject = await onInvoiceDialog(api);
        let answer!: () => void;
        const quoted = api.routes[PRICE] as (call: { url: URL }) => { body: unknown };
        api.routes[PRICE] = (call) => new Promise((resolve) => (answer = () => resolve(quoted(call))));
        type(subject, 6);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        commit(subject);
        answer();
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        await settle();
        expect(priceCalls(api).slice(1)).toEqual(['6']);
        expect(subject.data).toMatchObject({ invoicePriceQuantity: 6, invoicePriceLoading: false });
      });

      it('quotes a stepper change made while a quote is in flight', async () => {
        const api = fakeApi({});
        const subject = await onInvoiceDialog(api);
        let answer!: () => void;
        const quoted = api.routes[PRICE] as (call: { url: URL }) => { body: unknown };
        api.routes[PRICE] = (call) => new Promise((resolve) => (answer = () => resolve(quoted(call))));
        type(subject, 6);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        subject.hub.changeInvoiceQuantity(1);
        answer();
        await settle();
        api.routes[PRICE] = quoted;
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        await settle();
        expect(priceCalls(api).slice(1)).toEqual(['6', '7']);
        expect(subject.data).toMatchObject({ quantity: 7, invoicePriceQuantity: 7, invoicePriceLoading: false });
      });

      it('quotes the clamped quantity when the commit changes it', async () => {
        const api = fakeApi({});
        const subject = await onInvoiceDialog(api);
        type(subject, 2);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        commit(subject);
        await vi.advanceTimersByTimeAsync(INVOICE_PRICE_DEBOUNCE_MS);
        await settle();
        expect(priceCalls(api).slice(1)).toEqual(['3']);
        expect(subject.data).toMatchObject({ quantity: 3, invoicePriceQuantity: 3, invoicePriceLoading: false });
      });
    });

    it('refuses to buy while the quote is for another quantity', async () => {
      const api = fakeApi({});
      const { hub, data, invoiceCaptcha } = await onInvoiceDialog(api);
      data.quantity = 9;
      hub.onInvoiceQuantityChanged();
      hub.startInvoiceCheckout();
      expect(invoiceCaptcha.verify).not.toHaveBeenCalled();
      expect(data.inProgress).toBe(false);
    });
  });

  describe('seats', () => {
    async function manage(terms: object, processor = 'PADDLE', status = 'ACTIVE') {
      const api = fakeApi({
        [SESSION]: session('b1'),
        [TERMS]: { body: { self_service: true, ...terms } },
        [CONTEXT]: { body: context },
        [SUBSCRIPTION]: { body: { ...subscription, processor, status } },
        [LICENSE]: { body: 'eyJ.license' },
        'GET /billing/manage/subscription/hub1/payment-method': { body: { url: 'https://checkout.paddle.test/override' } },
      });
      return { api, ...(await start('session=s1')) };
    }

    it('changes the seats once the customer confirms the quoted change, then returns to the Hub', async () => {
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/seats/preview'] = { body: { next_payment: { date: '2030-01-01' }, prorated_amount: null } };
      api.routes['POST /billing/manage/subscription/hub1/seats'] = { status: 204 };
      hub.openChangeSeatsModal();
      data.quantity = 9;
      hub.askForChangeSeatsConfirmation();
      await settle();
      expect(new URLSearchParams(api.callsTo('POST', '/billing/manage/subscription/hub1/seats/preview')[0].body).get('quantity')).toBe('9');
      expect(data.changeSeatsModal).toMatchObject({ quoted: true, nextPayment: { date: '2030-01-01' }, invoicePreview: null });
      api.routes[SUBSCRIPTION] = { body: { ...subscription, seats: 9 } };
      api.routes[SESSION] = session('b2');
      hub.changeQuantity();
      // closing the dialog resets the edit, as the component's close handler does
      hub.cancelChangeSeats();
      await settle();
      expect(new URLSearchParams(api.callsTo('POST', '/billing/manage/subscription/hub1/seats')[0].body).get('quantity')).toBe('9');
      expect(data.details!.seats).toBe(9);
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it('waits for the payment webhook to record a card seat change before it returns to the Hub', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const { api, hub, data } = await manage({});
      let recorded = false;
      api.routes[SESSION] = () => session(recorded ? 'b2' : 'b1');
      api.routes[SUBSCRIPTION] = () => ({ body: { ...subscription, seats: recorded ? 9 : 7 } });
      api.routes[LICENSE] = () => ({ body: recorded ? 'eyJ.9seats' : 'eyJ.7seats' });
      api.routes['POST /billing/manage/subscription/hub1/seats'] = { status: 204 };
      const licenseCalls = api.callsTo('GET', '/licenses/hub').length;
      data.quantity = 9;
      hub.changeQuantity();
      await settle();
      expect(data).toMatchObject({ token: null, needsTokenRefresh: true, inProgress: true });
      expect(href).toBe('');
      recorded = true;
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS);
      await settle();
      expect(api.callsTo('GET', '/licenses/hub')).toHaveLength(licenseCalls + 1);
      expect(data).toMatchObject({ token: 'eyJ.9seats', details: { seats: 9 } });
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it('checks an invoice-billed seat change for its new billing once, and stays on the page when it is missing', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const { api, hub, data } = await manage({}, 'ESPOCRM');
      api.routes['POST /billing/manage/subscription/hub1/seats'] = { status: 204 };
      const sessionReads = api.callsTo('GET', '/billing/session/s1').length;
      data.quantity = 9;
      hub.changeQuantity();
      await settle();
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS * BILLING_LINK_POLL_ATTEMPTS);
      expect(api.callsTo('GET', '/billing/session/s1')).toHaveLength(sessionReads + 1);
      expect(data).toMatchObject({ token: null, errorMessage: 'Refreshing license failed.', inProgress: false, billingLinkMissing: true });
      expect(href).toBe('');
    });

    it('compares a seat change with the billing an earlier change was linked to after the page stopped waiting', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/seats'] = { status: 204 };
      data.quantity = 9;
      hub.changeQuantity();
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS * BILLING_LINK_POLL_ATTEMPTS);
      expect(data.errorMessage).toBe('Refreshing license failed.');
      api.routes[SESSION] = session('b2');
      data.quantity = 11;
      hub.changeQuantity();
      await settle();
      expect(data).toMatchObject({ needsTokenRefresh: true, inProgress: true });
      api.routes[SESSION] = session('b3');
      await vi.advanceTimersByTimeAsync(BILLING_LINK_POLL_DELAY_MS);
      await settle();
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it.each(['PADDLE', 'PADDLE_CLASSIC'])('reports a %s pause in a running period as scheduled', async (processor) => {
      const { data } = await manage({}, processor, 'PAUSED');
      expect(data.details!.pauseScheduled).toBe(true);
    });

    it('resumes a paused subscription, then returns to the Hub', async () => {
      const { api, hub, data } = await manage({}, 'PADDLE_CLASSIC', 'PAUSED');
      expect(data.details!.status).toBe('PAUSED');
      api.routes['POST /billing/manage/subscription/hub1/resume'] = { status: 204 };
      api.routes[SUBSCRIPTION] = { body: { ...subscription, processor: 'PADDLE_CLASSIC', status: 'ACTIVE' } };
      data.restartModal.open = true;
      hub.restart();
      await settle();
      expect(api.callsTo('POST', '/billing/manage/subscription/hub1/resume')).toHaveLength(1);
      expect(data).toMatchObject({ restartModal: { open: false }, details: { status: 'ACTIVE' } });
      expect(href).toBe('https://hub.test/app?session=s1');
    });

    it('cancels a subscription and stays on the page, even after an earlier transfer to the Hub', async () => {
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/cancel'] = { status: 204 };
      api.routes[SUBSCRIPTION] = { body: { ...subscription, status: 'CANCELLED' } };
      data.shouldTransferToHub = true;
      data.cancelModal.open = true;
      hub.cancel();
      await settle();
      expect(api.callsTo('POST', '/billing/manage/subscription/hub1/cancel')).toHaveLength(1);
      expect(data).toMatchObject({ cancelModal: { open: false }, details: { status: 'CANCELLED' }, errorMessage: '', inProgress: false });
      expect(href).toBe('');
    });

    it.each([409, 502])('shows a subscription as cancelled when the request answers %i but it is', async (status) => {
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/cancel'] = { status };
      api.routes[SUBSCRIPTION] = { body: { ...subscription, status: 'CANCELLED' } };
      data.cancelModal.open = true;
      hub.cancel();
      await settle();
      expect(data).toMatchObject({ cancelModal: { open: false }, details: { status: 'CANCELLED' }, errorMessage: '', inProgress: false });
    });

    it.each([
      ['still runs', { body: subscription }],
      ['cannot be read either', { status: 500 }],
    ])('keeps the dialog open with the error when the cancellation fails and the subscription %s', async (_, answer) => {
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/cancel'] = { status: 502 };
      api.routes[SUBSCRIPTION] = answer;
      data.cancelModal.open = true;
      hub.cancel();
      await settle();
      expect(data).toMatchObject({
        state: 'EXISTING_CUSTOMER',
        cancelModal: { open: true },
        details: { status: 'ACTIVE' },
        errorMessage: 'Canceling subscription failed.',
        inProgress: false,
      });
    });

    it.each([
      [401, 'CREATE_SESSION'],
      [404, 'NEW_CUSTOMER'],
    ])('answers a cancellation %i with %s', async (status, state) => {
      const { api, hub, data } = await manage({});
      api.routes['POST /billing/manage/subscription/hub1/cancel'] = { status };
      api.routes[SUBSCRIPTION] = { status };
      hub.cancel();
      await settle();
      expect(data).toMatchObject({ state, errorMessage: '', inProgress: false });
    });

    it("restores the subscription's seats when a seat edit is cancelled", async () => {
      const { hub, data } = await manage({});
      hub.openChangeSeatsModal();
      data.quantity = 9;
      hub.cancelChangeSeats();
      expect(data.quantity).toBe(7);
      expect(data.changeSeatsModal.open).toBe(false);
    });

    it.each([
      [{ seats: null }, context, 7],
      [{ seats: 10 }, context, 10],
      [{ seats: null }, { ...context, quantity_max: 5 }, 5],
    ])('takes the checkout fallback quantity from terms %o and context %o', async (terms, checkoutContext, quantity) => {
      const { api, hub, data } = await manage({}, 'PADDLE_CLASSIC');
      hub.openChangeSeatsModal();
      data.quantity = 9;
      hub.cancelChangeSeats();
      api.routes[TERMS] = { body: { self_service: true, ...terms } };
      api.routes[CONTEXT] = { body: checkoutContext };
      api.routes[SUBSCRIPTION] = { status: 404 };
      paddle.Checkout.open.mockImplementationOnce(({ successCallback }: { successCallback: () => void }) => successCallback());
      hub.updatePaymentMethod('en');
      await settle();
      expect(data.state).toBe('NEW_CUSTOMER');
      expect(data.quantity).toBe(quantity);
    });
  });
});

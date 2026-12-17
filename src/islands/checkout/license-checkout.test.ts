import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { fakeApi, paddleStub, settle } from '@/islands/hub-billing/fake-api.test-support';

const paddle = paddleStub();
vi.mock('@/client/paddle', () => ({ loadPaddleBilling: vi.fn(async () => paddle) }));

const { loadPaddleBilling } = await import('@/client/paddle');
const { useAndroidLicense, useDesktopLicense } = await import('./license-checkout');

const paddleConfig = { paddleToken: 't', paddleSandbox: true, apiBaseUrl: 'https://api.test' };

function validForm() {
  const form = document.createElement('form');
  return ref(form);
}

/** Runs a buy and returns the checkout it opened, failing when it opened none (the last call may be an earlier test's). */
async function openedBy(buy: () => void) {
  const before = paddle.Checkout.open.mock.calls.length;
  buy();
  await settle();
  expect(paddle.Checkout.open.mock.calls.length).toBe(before + 1);
  return paddle.Checkout.open.mock.calls.at(-1)![0];
}

async function buyAndroid(search: string, salePriceId?: string) {
  vi.stubGlobal('location', { search });
  const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android', salePriceId }, validForm());
  android.start();
  await settle();
  Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
  return openedBy(() => android.buy('en'));
}

async function buyDesktop(search: string, { salePriceId, selectedPriceIndex = 1 }: { salePriceId?: string; selectedPriceIndex?: number } = {}) {
  vi.stubGlobal('location', { search });
  const desktop = useDesktopLicense({ ...paddleConfig, priceIds: ['pri_a', 'pri_b', 'pri_c'], salePriceId }, validForm());
  desktop.start();
  await settle();
  Object.assign(desktop.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
  desktop.order.selectedPriceIndex = selectedPriceIndex;
  return openedBy(() => desktop.buy('de'));
}

describe('license checkouts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prefills the coupon from the URL in the Android checkout', async () => {
    expect(await buyAndroid('?coupon=BF20')).toEqual({
      settings: { locale: 'en' },
      items: [{ priceId: 'pri_android', quantity: 1 }],
      customer: { email: 'a@b.c' },
      discountCode: 'BF20',
    });
  });

  it('opens the Android checkout without a discount when the URL has no coupon', async () => {
    expect(await buyAndroid('')).not.toHaveProperty('discountCode');
  });

  it('prefills the coupon from the URL in the desktop checkout', async () => {
    expect(await buyDesktop('?coupon=BF20')).toMatchObject({ items: [{ priceId: 'pri_b', quantity: 1 }], discountCode: 'BF20' });
  });

  it('opens the desktop checkout without a discount for an empty coupon', async () => {
    expect(await buyDesktop('?coupon=')).not.toHaveProperty('discountCode');
  });

  it('sells the Android license at the sale price during a sale', async () => {
    expect(await buyAndroid('', 'pri_sale')).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
  });

  it('applies the desktop sale price to the first tier only', async () => {
    expect(await buyDesktop('', { salePriceId: 'pri_sale', selectedPriceIndex: 0 })).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
    expect(await buyDesktop('', { salePriceId: 'pri_sale', selectedPriceIndex: 1 })).toMatchObject({ items: [{ priceId: 'pri_b', quantity: 1 }] });
  });

  it('refuses mismatched email addresses', async () => {
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
    android.start();
    Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.d' });
    const opened = paddle.Checkout.open.mock.calls.length;
    android.buy('en');
    await settle();
    expect(paddle.Checkout.open.mock.calls.length).toBe(opened);
    expect(android.data).toMatchObject({ errorMessage: 'Email addresses do not match.', inProgress: false });
  });

  it('shows the purchase as complete once Paddle reports it, with umami blocked', () => {
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
    android.start();
    const eventCallback = vi.mocked(loadPaddleBilling).mock.calls.at(-1)![0].eventCallback!;
    android.data.inProgress = true;
    eventCallback({ name: 'checkout.closed' });
    expect(android.data).toMatchObject({ inProgress: false, success: false });
    android.data.inProgress = true;
    eventCallback({ name: 'checkout.completed', data: { currency_code: 'EUR', totals: { tax: 3.99, total: 24.99 } } });
    expect(android.data).toMatchObject({ inProgress: false, success: true });
  });

  it.each([
    ['android-getkey-checkout-success', () => useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm())],
    ['supporter-cert-funder-checkout-success', () => useDesktopLicense({ ...paddleConfig, priceIds: ['pri_a', 'pri_b', 'pri_c'] }, validForm())],
  ])('reports a completed purchase to umami as %s, net of tax', (umamiEvent, useLicense) => {
    const track = vi.fn();
    vi.stubGlobal('umami', { track });
    vi.stubGlobal('location', { search: '' });
    useLicense().start();
    const eventCallback = vi.mocked(loadPaddleBilling).mock.calls.at(-1)![0].eventCallback!;
    const data = { currency_code: 'USD', totals: { tax: 3.19, total: 19.99 } };
    eventCallback({ name: 'checkout.closed', data });
    expect(track).not.toHaveBeenCalled();
    eventCallback({ name: 'checkout.completed', data });
    expect(track.mock.calls).toEqual([[umamiEvent, { revenue: 16.8, currency: 'USD' }]]);
  });

  it('reports a Paddle that fails to load instead of spinning, and loads it again on the next attempt', async () => {
    const blocked = new Error('blocked');
    vi.mocked(loadPaddleBilling).mockRejectedValueOnce(blocked).mockRejectedValueOnce(blocked);
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
    android.start();
    await settle();
    expect(android.data.errorMessage).toBe('Retrieving price failed. Please try again later.');
    Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
    android.buy('en');
    await settle();
    expect(android.data).toMatchObject({ inProgress: false, errorMessage: 'Loading Paddle failed. Please try again later.' });
    const opened = paddle.Checkout.open.mock.calls.length;
    android.buy('en');
    await settle();
    expect(paddle.Checkout.open.mock.calls.length).toBe(opened + 1);
    expect(android.price.value).not.toBeNull();
  });

  it('quotes the sale price before a checkout that follows a failed load', async () => {
    const blocked = new Error('blocked');
    vi.mocked(loadPaddleBilling).mockRejectedValueOnce(blocked);
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android', salePriceId: 'pri_sale' }, validForm());
    android.start();
    await settle();
    expect(android.data.discountedPrice).toBeNull();
    Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
    expect(await openedBy(() => android.buy('en'))).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
  });

  it('applies the desktop sale price to a checkout that follows a failed load', async () => {
    vi.mocked(loadPaddleBilling).mockRejectedValueOnce(new Error('blocked'));
    expect(await buyDesktop('', { salePriceId: 'pri_sale', selectedPriceIndex: 0 })).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
  });

  it('reports a regular price that fails to load and asks for it again on the next buy', async () => {
    paddle.PricePreview.mockImplementationOnce(() => Promise.reject(new Error('preview')));
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
    android.start();
    await settle();
    expect(android.data.errorMessage).toBe('Retrieving price failed. Please try again later.');
    expect(android.price.value).toBeNull();
    Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
    expect(await openedBy(() => android.buy('en'))).toMatchObject({ items: [{ priceId: 'pri_android', quantity: 1 }] });
    expect(android.price.value).toMatchObject({ priceId: 'pri_android' });
  });

  it('asks for a sale price that failed to load again on the next buy', async () => {
    const answer = paddle.PricePreview.getMockImplementation()!;
    paddle.PricePreview.mockImplementationOnce(answer).mockImplementationOnce(() => Promise.reject(new Error('sale')));
    vi.stubGlobal('location', { search: '' });
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android', salePriceId: 'pri_sale' }, validForm());
    android.start();
    await settle();
    expect(android.data).toMatchObject({ discountedPrice: null, errorMessage: '' });
    Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
    expect(await openedBy(() => android.buy('en'))).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
  });

  describe('a buy during the quote', () => {
    const deferred = () => {
      let resolve!: (value: unknown) => void;
      let reject!: (reason: unknown) => void;
      const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
      return { promise, resolve, reject };
    };
    const preview = (priceId: string) => ({
      data: { currencyCode: 'EUR', details: { lineItems: [{ price: { id: priceId }, totals: { total: '800' }, formattedTotals: { total: '€8' } }] } },
    });

    it('waits for the sale price even when the regular price fails, then clears the price error', async () => {
      const sale = deferred();
      paddle.PricePreview.mockImplementationOnce(() => Promise.reject(new Error('regular'))).mockImplementationOnce(() => sale.promise as never);
      vi.stubGlobal('location', { search: '' });
      const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android', salePriceId: 'pri_sale' }, validForm());
      android.start();
      Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
      const opened = paddle.Checkout.open.mock.calls.length;
      android.buy('en');
      await settle();
      expect(paddle.Checkout.open.mock.calls.length).toBe(opened);
      sale.resolve(preview('pri_sale'));
      await settle();
      expect(paddle.Checkout.open.mock.calls.length).toBe(opened + 1);
      expect(paddle.Checkout.open.mock.calls.at(-1)![0]).toMatchObject({ items: [{ priceId: 'pri_sale', quantity: 1 }] });
      expect(android.data.errorMessage).toBe('');
    });

    it('reports a Paddle load that fails while the buy waits for it', async () => {
      const load = deferred();
      // the quote at mount and the buy share the pending load, as the cached loader hands out
      vi.mocked(loadPaddleBilling)
        .mockImplementationOnce(() => load.promise as never)
        .mockImplementationOnce(() => load.promise as never);
      vi.stubGlobal('location', { search: '' });
      const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
      android.start();
      Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
      android.buy('en');
      load.reject(new Error('blocked'));
      await settle();
      expect(android.data).toMatchObject({ inProgress: false, errorMessage: 'Loading Paddle failed. Please try again later.' });
    });

    it('keeps a quote that succeeded for the next buy', async () => {
      vi.stubGlobal('location', { search: '' });
      const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android', salePriceId: 'pri_sale' }, validForm());
      android.start();
      await settle();
      const before = paddle.PricePreview.mock.calls.length;
      Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
      await openedBy(() => android.buy('en'));
      expect(paddle.PricePreview.mock.calls.length).toBe(before);
    });

    it('joins the quote under way instead of asking again', async () => {
      const regular = deferred();
      paddle.PricePreview.mockImplementationOnce(() => regular.promise as never);
      const before = paddle.PricePreview.mock.calls.length;
      vi.stubGlobal('location', { search: '' });
      const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
      android.start();
      Object.assign(android.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
      android.buy('en');
      regular.resolve(preview('pri_android'));
      await settle();
      expect(paddle.PricePreview.mock.calls.length - before).toBe(1);
    });

    it('checks out the desktop order as it was when the buyer clicked Buy', async () => {
      const regular = deferred();
      paddle.PricePreview.mockImplementationOnce(() => regular.promise as never);
      vi.stubGlobal('location', { search: '' });
      const desktop = useDesktopLicense({ ...paddleConfig, priceIds: ['pri_a', 'pri_b', 'pri_c'] }, validForm());
      desktop.start();
      Object.assign(desktop.data, { email: 'a@b.c', emailConfirm: 'a@b.c' });
      Object.assign(desktop.order, { selectedPriceIndex: 0, quantity: 2 });
      desktop.buy('en');
      Object.assign(desktop.order, { selectedPriceIndex: 2, quantity: 5 });
      desktop.data.email = 'x@y.z';
      const opened = paddle.Checkout.open.mock.calls.length;
      regular.resolve({
        data: { currencyCode: 'EUR', details: { lineItems: ['pri_a', 'pri_b', 'pri_c'].map((id) => preview(id).data.details.lineItems[0]) } },
      });
      await settle();
      expect(paddle.Checkout.open.mock.calls.length).toBe(opened + 1);
      expect(paddle.Checkout.open.mock.calls.at(-1)![0]).toMatchObject({ items: [{ priceId: 'pri_a', quantity: 2 }], customer: { email: 'a@b.c' } });
    });
  });

  describe('newsletter opt-in', () => {
    async function buyWith(acceptNewsletter: boolean, emailConfirm = 'a@b.c') {
      const api = fakeApi({ 'POST /connect/newsletter/subscribe': { status: 200 } });
      vi.stubGlobal('location', { search: '' });
      const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
      android.start();
      await settle();
      Object.assign(android.data, { email: 'a@b.c', emailConfirm, acceptNewsletter, captcha: 'solution' });
      android.buy('en');
      await settle();
      return api.callsTo('POST', '/connect/newsletter/subscribe');
    }

    it('subscribes a buyer who opted in', async () => {
      const calls = await buyWith(true);
      expect(calls.map((call) => JSON.parse(call.body!))).toEqual([{ email: 'a@b.c', listIds: ['cryptomator'], captcha: 'solution' }]);
    });

    it('leaves a buyer who did not opt in off the list', async () => {
      expect(await buyWith(false)).toHaveLength(0);
    });

    it('subscribes before checking the email confirmation, as the checkout always has', async () => {
      expect(await buyWith(true, 'a@b.d')).toHaveLength(1);
    });
  });

  it('shows the sale discount in whole percent of the regular price', () => {
    const android = useAndroidLicense({ ...paddleConfig, priceId: 'pri_android' }, validForm());
    android.data.discountedPrice = { priceId: 'pri_sale', amount: '800' };
    expect(android.discountPercent('1000')).toBe('20');
    expect(android.discountPercent('0')).toBe('0');
    expect(android.discountPercent(undefined)).toBe('0');
  });

  it('reports desktop prices that fail to load', async () => {
    vi.mocked(loadPaddleBilling).mockRejectedValueOnce(new Error('blocked'));
    vi.stubGlobal('location', { search: '' });
    const desktop = useDesktopLicense({ ...paddleConfig, priceIds: ['pri_a', 'pri_b', 'pri_c'] }, validForm());
    desktop.start();
    await settle();
    expect(desktop.data.errorMessage).toBe('Retrieving prices failed. Please try again later.');
  });
});

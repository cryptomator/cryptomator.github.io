import { reactive, ref, type Ref } from 'vue';
import { loadPaddleBilling, type PaddleBilling, type PaddleEvent, type PricePreviewLineItem } from '@/client/paddle';
import { subscribeToNewsletter } from '@/client/newsletter';
import { formValid } from '@/islands/shared/form-validity';

declare global {
  interface Window {
    umami?: { track(event: string, data: Record<string, unknown>): void };
  }
}

export interface PaddleConfig {
  paddleToken: string;
  paddleSandbox: boolean;
}

/** What a license checkout needs besides its price IDs: Paddle, the sale price, and the api for the newsletter opt-in. */
export type LicenseConfig = PaddleConfig & { apiBaseUrl: string; salePriceId?: string };

export interface Price {
  priceId: string;
  currencyCode?: string;
  amount?: string;
  formattedAmount?: string;
}

/** The order as validated when the buyer clicked Buy; edits made while the checkout opens do not reach Paddle. */
interface Order {
  priceId: string;
  quantity: number;
  email: string;
  /** Whether the sale price replaces this price. */
  discountable: boolean;
}

const priceOf = (item: PricePreviewLineItem, currencyCode?: string): Price => ({
  priceId: item.price.id,
  currencyCode,
  amount: item.totals.total,
  formattedAmount: item.formattedTotals.total,
});

/** An ad blocker may keep umami from loading, so a completed checkout can go unreported. */
function trackRevenue(umamiEvent: string, data: PaddleEvent['data']) {
  if (data) {
    window.umami?.track(umamiEvent, { revenue: Number((data.totals.total - data.totals.tax).toFixed(2)), currency: data.currency_code });
  }
}

/**
 * The state and Paddle wiring both license checkouts share: Paddle owned by the page's checkout, validation, a coupon
 * from the URL, one quote of the regular prices (`quoteRegular`) and the sale price, and the revenue of a completed
 * checkout reported to umami as `umamiEvent`.
 */
function useLicenseCheckout(
  config: LicenseConfig,
  form: Readonly<Ref<HTMLFormElement | null>>,
  quoteRegular: (paddle: PaddleBilling) => Promise<void>,
  quoteFailedMessage: string,
  umamiEvent: string,
) {
  const data = reactive({
    email: '',
    emailConfirm: '',
    errorMessage: '',
    success: false,
    inProgress: false,
    acceptNewsletter: false,
    captcha: null as string | null,
    discountedPrice: null as Price | null,
  });
  let coupon = '';
  // kept while pending and once it succeeded, so a buy joins it; dropped after a failure, so the next buy quotes again
  let quote: Promise<void> | undefined;

  /** Paddle owned by this checkout; asked for on each use, so an attempt after a failed load fetches it again. */
  function paddle() {
    return loadPaddleBilling({
      token: config.paddleToken,
      sandbox: config.paddleSandbox,
      eventCallback: (event) => {
        if (event.name === 'checkout.completed') {
          data.success = true;
          data.errorMessage = '';
          data.inProgress = false;
          trackRevenue(umamiEvent, event.data);
        } else if (event.name === 'checkout.closed') {
          data.inProgress = false;
        }
      },
    });
  }

  function quoteSale(paddle: PaddleBilling) {
    if (!config.salePriceId) {
      return Promise.resolve();
    }
    return paddle.PricePreview({ items: [{ priceId: config.salePriceId, quantity: 1 }] }).then((result) => {
      data.discountedPrice = priceOf(result.data.details.lineItems[0]);
    });
  }

  /**
   * Settles once both previews have settled, so no checkout opens while the sale price is pending. Rejects when Paddle
   * or the regular price failed to load; a failed sale price only means the next buy asks for the quote again.
   */
  function quotePrices() {
    quote ??= paddle()
      .then((paddle) => Promise.allSettled([quoteRegular(paddle), quoteSale(paddle)]))
      .then(([regular, sale]) => {
        if (regular.status === 'rejected') {
          throw regular.reason;
        }
        if (sale.status === 'rejected') {
          quote = undefined;
        }
      })
      .catch((error) => {
        quote = undefined;
        data.errorMessage = quoteFailedMessage;
        throw error;
      });
    return quote;
  }

  /** Reads the coupon and quotes the prices; runs in the browser only. */
  function start() {
    coupon = new URLSearchParams(location.search).get('coupon') ?? '';
    quotePrices().catch(() => undefined);
  }

  function readyToCheckOut() {
    if (data.acceptNewsletter) {
      subscribeToNewsletter({ apiBaseUrl: config.apiBaseUrl, email: data.email, listId: 'cryptomator', captcha: data.captcha }).catch(() => undefined);
    }
    if (!formValid(form.value, (message) => (data.errorMessage = message))) {
      return false;
    }
    if (data.email !== data.emailConfirm) {
      data.errorMessage = 'Email addresses do not match.';
      return false;
    }
    data.inProgress = true;
    data.errorMessage = '';
    data.success = false;
    return true;
  }

  /**
   * Opens Paddle for the order once the quote has settled, at the sale price when the order takes it and that preview
   * succeeded. A failed regular price does not hold the checkout back; a failed Paddle load reports that and lets the
   * buyer try again.
   */
  function openCheckout(locale: string, order: Order) {
    // the quote shares this load, so a failed load's message replaces the quote's
    Promise.allSettled([paddle(), quotePrices()]).then(([loaded]) => {
      if (loaded.status === 'rejected') {
        data.inProgress = false;
        data.errorMessage = 'Loading Paddle failed. Please try again later.';
        return;
      }
      data.errorMessage = '';
      loaded.value.Checkout.open({
        settings: { locale },
        items: [{ priceId: order.discountable && data.discountedPrice ? data.discountedPrice.priceId : order.priceId, quantity: order.quantity }],
        customer: { email: order.email },
        ...(coupon ? { discountCode: coupon } : {}),
      });
    });
  }

  /** The sale discount on a regular price, in whole percent. */
  function discountPercent(amount: string | undefined) {
    return data.discountedPrice && Number(amount) > 0 ? ((1 - Number(data.discountedPrice.amount) / Number(amount)) * 100).toFixed(0) : '0';
  }

  return { data, start, readyToCheckOut, openCheckout, discountPercent };
}

export function useAndroidLicense(config: LicenseConfig & { priceId: string }, form: Readonly<Ref<HTMLFormElement | null>>) {
  const price = ref<Price | null>(null);
  const checkout = useLicenseCheckout(
    config,
    form,
    (paddle) =>
      paddle.PricePreview({ items: [{ priceId: config.priceId, quantity: 1 }] }).then((result) => {
        price.value = priceOf(result.data.details.lineItems[0], result.data.currencyCode);
      }),
    'Retrieving price failed. Please try again later.',
    'android-getkey-checkout-success',
  );

  function buy(locale: string) {
    if (checkout.readyToCheckOut()) {
      checkout.openCheckout(locale, { priceId: config.priceId, quantity: 1, email: checkout.data.email, discountable: true });
    }
  }

  return { data: checkout.data, price, start: checkout.start, buy, discountPercent: checkout.discountPercent };
}

export function useDesktopLicense(config: LicenseConfig & { priceIds: string[] }, form: Readonly<Ref<HTMLFormElement | null>>) {
  const order = reactive({ prices: config.priceIds.map((priceId): Price => ({ priceId })), selectedPriceIndex: 1, quantity: 1 as number | string });
  const checkout = useLicenseCheckout(
    config,
    form,
    (paddle) =>
      paddle.PricePreview({ items: config.priceIds.map((priceId) => ({ priceId, quantity: 1 })) }).then((result) => {
        order.prices = result.data.details.lineItems.map((item) => priceOf(item, result.data.currencyCode));
      }),
    'Retrieving prices failed. Please try again later.',
    'supporter-cert-funder-checkout-success',
  );

  function buy(locale: string) {
    if (checkout.readyToCheckOut()) {
      const priceId = order.prices[order.selectedPriceIndex].priceId;
      // the sale price replaces the first tier only
      checkout.openCheckout(locale, {
        priceId,
        quantity: Number.parseInt(String(order.quantity)),
        email: checkout.data.email,
        discountable: priceId === config.priceIds[0],
      });
    }
  }

  return { data: checkout.data, order, start: checkout.start, buy, discountPercent: checkout.discountPercent };
}

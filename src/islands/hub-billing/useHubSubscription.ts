import { reactive, type Ref } from 'vue';
import { ApiError, get, postForm, postJson, request } from '@/client/api';
import { loadPaddleBilling, loadPaddleClassic, parsePaddleAmount, type PricePreviewLineItem } from '@/client/paddle';
import { formValid, showInvalidFields as showFormInvalid } from '@/islands/shared/form-validity';

export interface HubBillingConfig {
  apiBaseUrl: string;
  paddleToken: string;
  paddleSandbox: boolean;
  paddleVendorId: number;
  paddleHubSelfHostedYearlyPriceId: string;
  paddleHubSelfHostedMonthlyPriceId: string;
  paddleHubManagedYearlyPriceId: string;
  paddleHubManagedMonthlyPriceId: string;
  espocrmHubSelfHostedProductId: string;
  espocrmHubManagedProductId: string;
}

export type HubBillingState =
  | 'LOADING'
  | 'MISSING_PARAMS'
  | 'CREATE_SESSION'
  | 'CREATE_SESSION_SUCCESS'
  | 'LINK_EXPIRED'
  | 'LOAD_FAILED'
  | 'EXISTING_CUSTOMER'
  | 'NEW_CUSTOMER'
  | 'CONTRACT_BILLING'
  | 'CHECKOUT_SUCCESS';

interface Terms {
  self_service?: boolean;
  managed?: boolean;
  seats?: number | null;
  unit_price?: number | null;
}

interface CheckoutContext {
  quantity_min: number;
  quantity_max: number;
  billing_details?: Record<string, string | null> | null;
}

interface SubscriptionDetails {
  processor: string;
  status: string;
  seats: number;
  current_period_end: string;
  pauseScheduled: boolean;
}

type SubscriptionView = Omit<SubscriptionDetails, 'pauseScheduled'>;

interface PlanPrice {
  netAmount: number;
  grossAmount: number;
  currency: string;
}

export interface InvoicePrice {
  total: number | string;
  currency: string;
  product_name: string;
  unit_price: number | string;
  list_unit_price: number | string;
}

interface InvoicePreview {
  prorated_amount: number | null;
  credited_amount?: number | null;
  available_credit?: number | null;
  recurring_amount: number;
  currency: string;
  tax_rate?: number | string | null;
}

interface BillingSession {
  hubId: string;
  email: string;
  returnUrl: string;
  tokenTransfer: string;
  billingId: string | null;
}

interface CaptchaWidget {
  reset(): void;
  verify(): void;
}

// EspoCRM holds more than one account for these details, and only sales can merge them.
const DUPLICATE_RECORD_ERROR = 'We already hold a record for these billing details. Please contact us so we can complete your purchase.';

const MANUAL_PURCHASE_ERROR = 'We cannot complete this purchase automatically. Please contact us and we will finish it for you.';

// Paddle completes a checkout or seat change before its payment webhook links the session to the billing that records
// it. Until then the license endpoint still answers for the earlier billing, if any, so the page polls the session's
// link instead of the license. An invoice-billed purchase or seat change is linked before its request answers, so it is
// checked once.
export const BILLING_LINK_POLL_ATTEMPTS = 20;
export const BILLING_LINK_POLL_DELAY_MS = 3000;

/** How long the seat stepper waits for quiet before it asks for the invoice price. */
export const INVOICE_PRICE_DEBOUNCE_MS = 250;

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : 0);

export function extractHubId(license: string): string | null {
  try {
    const base64 = license.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)).jti;
  } catch (e) {
    console.error('Failed to parse hub token:', e);
    return null;
  }
}

export function useHubSubscription(
  config: HubBillingConfig,
  refs: { form: Readonly<Ref<HTMLFormElement | null>>; cardCaptcha: Readonly<Ref<CaptchaWidget | null>>; invoiceCaptcha: Readonly<Ref<CaptchaWidget | null>> },
) {
  const billingSessionUrl = `${config.apiBaseUrl}/billing/session`;
  const billingCustomerUrl = `${config.apiBaseUrl}/billing/customers/by-hub-id`;
  const cardCheckoutUrl = `${config.apiBaseUrl}/billing/paddle/checkout`;
  const invoiceCheckoutUrl = `${config.apiBaseUrl}/billing/espocrm/checkout`;
  const invoicePriceUrl = `${config.apiBaseUrl}/billing/espocrm/checkout/price`;
  const checkoutContextUrl = `${config.apiBaseUrl}/billing/espocrm/checkout/context`;
  const manageSubscriptionUrl = `${config.apiBaseUrl}/billing/manage/subscription`;
  const hubTermsUrl = `${config.apiBaseUrl}/billing/hub-terms`;
  const getLicenseUrl = `${config.apiBaseUrl}/licenses/hub`;

  const data = reactive({
    state: 'LOADING' as HubBillingState,
    captcha: null as string | null,
    cardCaptcha: null as string | null,
    invoiceCaptcha: null as string | null,
    session: null as string | null,
    tokenTransfer: null as string | null,
    hubId: null as string | null,
    returnUrl: null as string | null,
    terms: null as Terms | null,
    billingInterval: 'yearly' as 'yearly' | 'monthly',
    savingsPercent: null as number | null,
    yearlyPlanPrice: null as PlanPrice | null,
    monthlyPlanPrice: null as PlanPrice | null,
    errorMessage: '',
    inProgress: false,
    restartModal: { open: false },
    cancelModal: { open: false },
    invoiceCheckoutModal: { open: false },
    changeSeatsModal: {
      open: false,
      confirmation: false,
      quoted: false,
      nextPayment: null as { date: string } | null,
      invoicePreview: null as InvoicePreview | null,
    },
    token: null as string | null,
    details: null as SubscriptionDetails | null,
    quantity: 5 as number | string,
    email: '',
    needsEmail: false,
    lookupDone: false,
    redactedEmail: null as string | null,
    paymentMethod: 'card' as 'card' | 'invoice',
    invoicePrice: null as InvoicePrice | null,
    /** The seat count the shown invoice price was quoted for. */
    invoicePriceQuantity: null as number | null,
    invoicePriceLoading: false,
    invoicePriceError: false,
    checkoutContext: null as CheckoutContext | null,
    invoice: { account_name: '', vat_id: '', address_street: '', address_postal_code: '', address_city: '', address_country: '', invoice_email: '' },
    needsTokenRefresh: false,
    /** A purchase or seat change went through, but the page stopped waiting before its billing was linked. */
    billingLinkMissing: false,
    shouldTransferToHub: false,
  });

  let invoicePriceRequestId = 0;
  let invoicePriceTimer: ReturnType<typeof setTimeout> | undefined;
  let awaitingInvoiceCaptcha = false;
  /** The billing the session was linked to when last read; a purchase or seat change links it to a new one. */
  let linkedBillingId: string | null = null;
  /** How a purchase or seat change continues once its billing is linked, kept for a retry while the link is missing. */
  let afterBillingLinked: (() => void) | null = null;

  const authHeaders = () => ({ Authorization: `Bearer ${data.session}` });

  const getBillingSession = () => get<BillingSession>(`${billingSessionUrl}/${encodeURIComponent(data.session!)}`);

  const getSubscription = () => get<SubscriptionView>(`${manageSubscriptionUrl}/${data.hubId}`, undefined, authHeaders());

  function onRequestFailed(error: string) {
    data.errorMessage = error;
    data.inProgress = false;
  }

  // While the page is still on the spinner there is no screen to fall back to, so the failure gets its own
  // screen. The loaders also re-run from the rendered manage screen, where the error belongs inline instead
  // of replacing it.
  function onLoadFailed(error: string) {
    if (data.state === 'LOADING') {
      data.state = 'LOAD_FAILED';
    }
    onRequestFailed(error);
  }

  function paddle() {
    return loadPaddleBilling({
      token: config.paddleToken,
      sandbox: config.paddleSandbox,
      eventCallback: (event) => {
        if (event.name === 'checkout.completed') {
          onCheckoutSucceeded(false);
        } else if (event.name === 'checkout.closed' && data.state !== 'CHECKOUT_SUCCESS') {
          data.inProgress = false;
        }
      },
    });
  }

  /** Routes the page by its URL: a confirmation link's session, a Hub's id and return URL, or neither. */
  function start(searchParams: URLSearchParams) {
    const oldLicense = searchParams.get('oldLicense');
    if (oldLicense) {
      data.hubId = extractHubId(oldLicense);
    }
    data.hubId = data.hubId ?? searchParams.get('hub_id');
    const returnUrl = searchParams.get('return_url');
    if (returnUrl) {
      data.returnUrl = returnUrl;
    }
    // how the license is delivered to the Hub, stored in the billing session
    data.tokenTransfer = searchParams.get('token_transfer') ?? 'queryParam';
    data.session = searchParams.get('session');
    if (data.session) {
      // returned from the confirmation link: resolve the verified session, then manage or check out
      loadBillingSession();
    } else if (data.hubId && data.returnUrl) {
      // opened from the Hub without a verified session yet: the customer requests a confirmation link first
      data.state = 'CREATE_SESSION';
    } else {
      data.state = 'MISSING_PARAMS';
    }
  }

  function loadCheckoutPrerequisites() {
    loadTerms(() => {
      if (data.terms!.self_service === false) {
        data.state = 'CONTRACT_BILLING';
        data.errorMessage = '';
        data.inProgress = false;
        return;
      }
      // starts the Paddle.js download while the checkout context loads
      paddle().catch(() => undefined);
      loadCheckoutContext({ continueOnFailure: false }, () => {
        loadPrice(() => {
          data.state = 'NEW_CUSTOMER';
          data.errorMessage = '';
          data.inProgress = false;
        });
      });
    });
  }

  function loadManageSubscription() {
    // A reload keeps the loaded terms because the terms endpoint answers a dead session with 400. That failure would
    // end the load before the subscription details, whose 401 sends the customer to request a new confirmation link.
    if (data.terms) {
      loadManageContext();
    } else {
      loadTerms(() => loadManageContext());
    }
  }

  function loadManageContext() {
    // the change-seats stepper bounds itself by the same seat range the checkout uses
    loadCheckoutContext({ continueOnFailure: true }, () => loadManageSubscriptionDetails());
  }

  function loadManageSubscriptionDetails() {
    data.inProgress = true;
    data.errorMessage = '';
    getSubscription().then(onLoadSubscriptionSucceeded, (error) => onLoadSubscriptionFailed(error, 'Loading subscription failed.'));
  }

  function onLoadSubscriptionFailed(error: unknown, message: string) {
    const status = statusOf(error);
    if (status === 401) {
      data.state = 'CREATE_SESSION';
      data.errorMessage = '';
      data.inProgress = false;
    } else if (status === 404 && data.returnUrl) {
      loadCheckoutPrerequisites();
    } else if (status === 404) {
      data.state = 'MISSING_PARAMS';
      data.errorMessage = '';
      data.inProgress = false;
    } else {
      // A transient fault leaves the session valid, so another confirmation link would change nothing.
      onLoadFailed(message);
    }
  }

  function setDetails(subscription: SubscriptionView) {
    data.details = {
      processor: subscription.processor,
      status: subscription.status,
      seats: subscription.seats,
      current_period_end: subscription.current_period_end,
      // the api reports a Paddle Billing or Paddle Classic pause as PAUSED as soon as it is scheduled for the period's end,
      // so a period still running tells a scheduled pause from one in effect
      pauseScheduled:
        (subscription.processor === 'PADDLE' || subscription.processor === 'PADDLE_CLASSIC') &&
        subscription.status === 'PAUSED' &&
        new Date(subscription.current_period_end) > new Date(),
    };
    data.quantity = subscription.seats;
  }

  function onLoadSubscriptionSucceeded(subscription: SubscriptionView) {
    setDetails(subscription);
    data.state = 'EXISTING_CUSTOMER';
    data.errorMessage = '';
    data.inProgress = false;
    refreshToken();
  }

  function loadBillingSession() {
    data.inProgress = true;
    data.errorMessage = '';
    getBillingSession().then(
      (session) => {
        data.hubId = session.hubId;
        data.email = session.email;
        data.returnUrl = session.returnUrl;
        data.tokenTransfer = session.tokenTransfer;
        linkedBillingId = session.billingId;
        data.errorMessage = '';
        // The session is verified; a session already linked to a billing manages it (the manage endpoints
        // only accept linked sessions), an unlinked one belongs to a new customer heading into checkout.
        if (session.billingId) {
          loadManageSubscription();
        } else {
          loadCheckoutPrerequisites();
        }
      },
      (error) => {
        if (statusOf(error) === 404) {
          data.state = 'LINK_EXPIRED';
          data.errorMessage = '';
        } else if (data.hubId) {
          data.state = 'CREATE_SESSION';
          data.errorMessage = 'Loading billing session failed.';
        } else {
          data.state = 'MISSING_PARAMS';
          data.errorMessage = '';
        }
        data.inProgress = false;
      },
    );
  }

  function lookupCustomer() {
    data.inProgress = true;
    data.errorMessage = '';
    // The CREATE_SESSION screen's onload challenge gates this lookup, which tells whether the Hub is already linked
    // to a customer before the customer asks for a confirmation link.
    get<{ email: string }>(`${billingCustomerUrl}/${encodeURIComponent(data.hubId!)}`, { captcha: data.captcha }).then(
      (customer) => {
        // the Hub is linked: the redacted email shows where the link goes without revealing the address
        data.redactedEmail = customer.email;
        data.needsEmail = false;
        data.lookupDone = true;
        data.errorMessage = '';
        data.inProgress = false;
      },
      (error) => {
        // 404 means the Hub is not linked to a customer yet, so the customer enters the purchase email. Any other
        // failure falls back to the same entry but keeps the error visible. The lookup cannot be retried, since its
        // captcha solves only once, and the fallback is safe: for a known Hub the server ignores the entered address
        // and mails the one on file.
        data.inProgress = false;
        data.needsEmail = true;
        data.redactedEmail = null;
        data.lookupDone = true;
        data.errorMessage = statusOf(error) === 404 ? '' : 'Looking up your subscription failed.';
      },
    );
  }

  function createSession() {
    if (!formValid(refs.form.value, (message) => (data.errorMessage = message))) {
      return;
    }
    data.inProgress = true;
    data.errorMessage = '';
    const body: Record<string, unknown> = {
      hubId: data.hubId,
      returnUrl: data.returnUrl,
      tokenTransfer: data.tokenTransfer,
      verificationLinkTarget: 'billing',
      captcha: data.captcha,
    };
    if (data.email) {
      body.email = data.email;
    }
    postJson(billingSessionUrl, body).then(
      () => {
        data.state = 'CREATE_SESSION_SUCCESS';
        data.inProgress = false;
        data.errorMessage = '';
      },
      () => onRequestFailed('Requesting confirmation link failed.'),
    );
  }

  function loadTerms(continueHandler: () => void) {
    data.inProgress = true;
    data.errorMessage = '';
    get<Terms>(hubTermsUrl, { hub_id: data.hubId, session: data.session }).then(
      (terms) => {
        data.terms = terms;
        // a manage reload that falls back to checkout keeps the seats the subscription had
        data.quantity = terms.seats ?? data.details?.seats ?? data.quantity;
        data.errorMessage = '';
        data.inProgress = false;
        continueHandler();
      },
      () => onLoadFailed('Loading billing terms failed.'),
    );
  }

  function priceIds() {
    return data.terms!.managed
      ? { yearly: config.paddleHubManagedYearlyPriceId, monthly: config.paddleHubManagedMonthlyPriceId }
      : { yearly: config.paddleHubSelfHostedYearlyPriceId, monthly: config.paddleHubSelfHostedMonthlyPriceId };
  }

  function loadPrice(continueHandler: () => void) {
    data.inProgress = true;
    data.errorMessage = '';
    const { yearly, monthly } = priceIds();
    // Paddle refuses a quantity below the Hub prices' minimum, which the seat range's minimum meets, so quote that
    // and read the unit totals
    const quantity = data.checkoutContext!.quantity_min;
    paddle()
      .then((paddle) => paddle.PricePreview({ items: [yearly, monthly].map((priceId) => ({ priceId, quantity })) }))
      .then((result) => {
        const currency = result.data.currencyCode;
        const unitPrice = (priceId: string) => {
          const unitTotals = (result.data.details.lineItems.find((item) => item.price.id === priceId) as PricePreviewLineItem).unitTotals;
          return { net: parsePaddleAmount(unitTotals.subtotal, currency), gross: parsePaddleAmount(unitTotals.total, currency) };
        };
        const yearlyPrice = unitPrice(yearly);
        const monthlyPrice = unitPrice(monthly);
        const taxRate = yearlyPrice.gross / yearlyPrice.net;
        const yearlyNet = (data.terms!.unit_price ?? yearlyPrice.net) / 12;
        data.yearlyPlanPrice = { netAmount: yearlyNet, grossAmount: yearlyNet * taxRate, currency };
        data.monthlyPlanPrice = { netAmount: monthlyPrice.net, grossAmount: monthlyPrice.gross, currency };
        data.savingsPercent = Math.round((1 - yearlyPrice.net / (monthlyPrice.net * 12)) * 100);
        data.errorMessage = '';
        data.inProgress = false;
        continueHandler();
      })
      .catch(() => onLoadFailed('Loading price failed.'));
  }

  function selectedPriceId() {
    const { yearly, monthly } = priceIds();
    return data.billingInterval === 'monthly' ? monthly : yearly;
  }

  function checkout(locale: string) {
    if (!formValid(refs.form.value, (message) => (data.errorMessage = message))) {
      return;
    }
    data.inProgress = true;
    data.errorMessage = '';
    postForm<{ transaction_id: string }>(
      cardCheckoutUrl,
      { captcha: data.cardCaptcha, hub_id: data.hubId, price_id: selectedPriceId(), quantity: data.quantity, session: data.session },
      { response: 'json' },
    ).then(
      (transaction) => {
        // the card form shows only once the plan price has loaded through Paddle, so Paddle is loaded here
        paddle().then((paddle) =>
          paddle.Checkout.open({
            settings: { locale, allowLogout: false },
            transactionId: transaction.transaction_id,
            customer: { email: data.email },
          }),
        );
      },
      (error) => onRequestFailed(statusOf(error) === 409 ? MANUAL_PURCHASE_ERROR : 'Checkout failed.'),
    );
    // refresh the card captcha for a potential retry
    refs.cardCaptcha.value?.reset();
  }

  function invoiceProductId() {
    return data.terms?.managed ? config.espocrmHubManagedProductId : config.espocrmHubSelfHostedProductId;
  }

  function clampedQuantity(quantity: number) {
    const context = data.checkoutContext!;
    return Math.min(context.quantity_max, Math.max(context.quantity_min, quantity || context.quantity_min));
  }

  function cancelInvoicePriceTimer() {
    clearTimeout(invoicePriceTimer);
    invoicePriceTimer = undefined;
  }

  function loadInvoicePrice() {
    cancelInvoicePriceTimer();
    if (!invoiceProductId()) {
      return;
    }
    const quantity = Number(data.quantity);
    // Keep the previous price visible (dimmed) while reloading, so the summary doesn't jump on seat changes.
    data.invoicePriceLoading = true;
    data.invoicePriceError = false;
    // only the latest request may populate the summary after rapid seat changes
    const requestId = ++invoicePriceRequestId;
    get<InvoicePrice>(invoicePriceUrl, { hub_id: data.hubId, product_id: invoiceProductId(), quantity, session: data.session }).then(
      (price) => {
        if (requestId === invoicePriceRequestId) {
          data.invoicePrice = price;
          data.invoicePriceQuantity = quantity;
          data.invoicePriceLoading = false;
        }
      },
      () => {
        if (requestId === invoicePriceRequestId) {
          data.invoicePrice = null;
          data.invoicePriceQuantity = null;
          data.invoicePriceError = true;
          data.invoicePriceLoading = false;
        }
      },
    );
  }

  /**
   * A seat change on the invoice stepper: a response for an earlier quantity no longer counts, Buy waits, and the
   * price is asked for once the stepper has been quiet for a moment.
   */
  function onInvoiceQuantityChanged() {
    invoicePriceRequestId++;
    data.invoicePriceLoading = true;
    cancelInvoicePriceTimer();
    invoicePriceTimer = setTimeout(() => {
      invoicePriceTimer = undefined;
      const quantity = Number(data.quantity);
      if (Number.isInteger(quantity) && quantity === clampedQuantity(quantity)) {
        loadInvoicePrice();
      } else {
        // a value still being typed out of range is quoted once the field commits and clamps it
        data.invoicePriceLoading = false;
      }
    }, INVOICE_PRICE_DEBOUNCE_MS);
  }

  function setInvoiceQuantity(quantity: number) {
    const committed = clampedQuantity(quantity);
    const unchanged = committed === Number(data.quantity);
    data.quantity = committed;
    // The field commits on blur, also when the blurring click goes to Buy. An unchanged quantity keeps its quote, or
    // the quote its typing already asked for, so the commit does not hold Buy back again.
    if (unchanged && (data.invoicePriceLoading || data.invoicePriceQuantity === committed)) {
      return;
    }
    onInvoiceQuantityChanged();
  }

  function changeInvoiceQuantity(delta: number) {
    setInvoiceQuantity(parseInt(String(data.quantity), 10) + delta);
  }

  function openInvoiceCheckoutModal() {
    if (!invoiceFieldsValid()) {
      showInvalidFields();
      return;
    }
    data.errorMessage = '';
    awaitingInvoiceCaptcha = false;
    data.invoiceCheckoutModal.open = true;
    loadInvoicePrice();
  }

  /** Any way of closing the invoice dialog: nothing it started may buy afterwards. */
  function onInvoiceCheckoutModalClosed() {
    data.invoiceCheckoutModal.open = false;
    awaitingInvoiceCaptcha = false;
    cancelInvoicePriceTimer();
  }

  function loadCheckoutContext({ continueOnFailure }: { continueOnFailure: boolean }, continueHandler: () => void) {
    data.inProgress = true;
    data.errorMessage = '';
    get<CheckoutContext>(checkoutContextUrl, { hub_id: data.hubId, session: data.session }).then(
      (context) => {
        data.checkoutContext = context;
        data.quantity = clampedQuantity(Number(data.quantity));
        const details = context.billing_details;
        if (details) {
          // A returning customer is billed to the account on file, so the form shows those details instead of
          // collecting ones the purchase discards. An account may carry no VAT id or no address, and the form binds strings.
          data.invoice = {
            account_name: details.account_name ?? '',
            vat_id: details.vat_id ?? '',
            address_street: details.address_street ?? '',
            address_postal_code: details.address_postal_code ?? '',
            address_city: details.address_city ?? '',
            address_country: details.address_country ?? '',
            invoice_email: data.invoice.invoice_email,
          };
        }
        data.errorMessage = '';
        data.inProgress = false;
        continueHandler();
      },
      (error) => {
        if (continueOnFailure) {
          continueHandler();
        } else {
          onLoadFailed(statusOf(error) === 409 ? DUPLICATE_RECORD_ERROR : 'Loading the checkout options failed.');
        }
      },
    );
  }

  function showInvalidFields() {
    showFormInvalid(refs.form.value, (message) => (data.errorMessage = message));
  }

  // Excludes the altcha widget's internal checkbox, whose checked state is mid-flight while the buy button
  // re-solves a challenge.
  function invoiceFieldsValid() {
    const fields = [...(refs.form.value?.querySelectorAll<HTMLInputElement>('input, select, textarea, button') ?? [])];
    return fields.filter((field) => !field.closest('altcha-widget')).every((field) => field.checkValidity());
  }

  function startInvoiceCheckout() {
    if (!invoiceFieldsValid()) {
      showInvalidFields();
      return;
    }
    if (data.invoicePriceLoading || data.invoicePriceQuantity !== Number(data.quantity)) {
      return;
    }
    // Challenges expire server-side within a minute, so the buy solves a fresh one. The checkout continues from its
    // verified event.
    data.inProgress = true;
    data.errorMessage = '';
    awaitingInvoiceCaptcha = true;
    refs.invoiceCaptcha.value?.reset();
    refs.invoiceCaptcha.value?.verify();
  }

  // One-shot: altcha's reset() does not abort an in-flight solve, so a stale solve and the fresh one can both fire
  // a verified event. Only the first may trigger the checkout, and only while the dialog is still open.
  function onInvoiceCaptchaVerified() {
    if (!data.invoiceCheckoutModal.open) {
      awaitingInvoiceCaptcha = false;
      return;
    }
    if (!awaitingInvoiceCaptcha) {
      return;
    }
    awaitingInvoiceCaptcha = false;
    invoiceCheckout();
  }

  function onInvoiceCaptchaFailed() {
    awaitingInvoiceCaptcha = false;
    data.inProgress = false;
  }

  function invoiceCheckout() {
    if (!invoiceFieldsValid()) {
      showInvalidFields();
      data.inProgress = false;
      return;
    }
    data.inProgress = true;
    data.errorMessage = '';
    const invoice = data.invoice;
    postForm(invoiceCheckoutUrl, {
      captcha: data.invoiceCaptcha,
      hub_id: data.hubId,
      product_id: invoiceProductId(),
      quantity: data.quantity,
      session: data.session,
      account_name: invoice.account_name,
      vat_id: invoice.vat_id,
      address_street: invoice.address_street,
      address_postal_code: invoice.address_postal_code,
      address_city: invoice.address_city,
      address_country: invoice.address_country,
      invoice_email: invoice.invoice_email,
    }).then(
      () => onCheckoutSucceeded(true),
      (error) => onRequestFailed(invoiceCheckoutError(statusOf(error))),
    );
  }

  function invoiceCheckoutError(status: number) {
    if (status === 409) {
      return MANUAL_PURCHASE_ERROR;
    }
    // The account on file supplies the billing details, and this form shows them read-only, so nothing the
    // customer can reach here explains the refusal.
    if (status === 400 && data.checkoutContext?.billing_details) {
      return MANUAL_PURCHASE_ERROR;
    }
    return 'Creating subscription failed.';
  }

  function onCheckoutSucceeded(linkedInline: boolean) {
    data.state = 'CHECKOUT_SUCCESS';
    data.invoiceCheckoutModal.open = false;
    afterBillingChange(linkedInline, refreshToken);
  }

  /**
   * Continues a purchase or seat change once the session is linked to the billing that records it, then returns to the
   * Hub. Until then the page holds no license, so neither it nor the Hub receives the one the change replaces.
   */
  function afterBillingChange(linkedInline: boolean, continueHandler: () => void) {
    data.shouldTransferToHub = !!data.returnUrl;
    afterBillingLinked = continueHandler;
    data.token = null;
    awaitBillingLink(linkedInline ? 1 : BILLING_LINK_POLL_ATTEMPTS);
  }

  function awaitBillingLink(attempts: number) {
    data.billingLinkMissing = false;
    data.needsTokenRefresh = true;
    data.inProgress = true;
    data.errorMessage = '';
    pollBillingLink(attempts);
  }

  function pollBillingLink(attempts: number) {
    const pollAgainOrFail = () => {
      if (attempts > 1) {
        setTimeout(() => pollBillingLink(attempts - 1), BILLING_LINK_POLL_DELAY_MS);
      } else {
        onBillingLinkMissing();
      }
    };
    getBillingSession().then(
      ({ billingId }) => {
        if (billingId && billingId !== linkedBillingId) {
          linkedBillingId = billingId;
          const continueHandler = afterBillingLinked!;
          afterBillingLinked = null;
          continueHandler();
        } else {
          pollAgainOrFail();
        }
      },
      // an expired session never links, any other failure may pass
      (error) => (statusOf(error) === 404 ? onBillingLinkMissing() : pollAgainOrFail()),
    );
  }

  function onBillingLinkMissing() {
    data.billingLinkMissing = true;
    onLicenseFailed();
  }

  function onLicenseFailed() {
    data.needsTokenRefresh = false;
    onRequestFailed('Refreshing license failed.');
  }

  /** A purchase or seat change still missing its billing link checks the link once more instead of fetching the license. */
  function retryLicense() {
    if (afterBillingLinked) {
      awaitBillingLink(1);
    } else {
      refreshToken();
    }
  }

  function onManageRequestFailed(error: unknown, message: string) {
    if (statusOf(error) === 401) {
      data.state = 'CREATE_SESSION';
    }
    onRequestFailed(message);
  }

  function updatePaymentMethod(locale: string) {
    data.inProgress = true;
    data.errorMessage = '';
    data.shouldTransferToHub = false;
    const isPaddleBilling = data.details!.processor === 'PADDLE';
    // Paddle Billing links to its customer portal, whose tab must open within the click for popup blockers to allow it
    const portal = isPaddleBilling ? window.open('', '_blank') : null;
    get<{ url: string }>(`${manageSubscriptionUrl}/${data.hubId}/payment-method`, undefined, authHeaders()).then(
      ({ url }) => {
        if (isPaddleBilling) {
          openCustomerPortal(portal, url);
        } else {
          openPaymentMethodCheckout(url, locale);
        }
      },
      (error) => {
        portal?.close();
        onManageRequestFailed(error, 'Updating payment method failed.');
      },
    );
  }

  function openCustomerPortal(portal: Window | null, url: string) {
    if (portal) {
      portal.opener = null;
      portal.location.href = url;
    } else {
      location.href = url;
    }
    data.inProgress = false;
  }

  function openPaymentMethodCheckout(url: string, locale: string) {
    loadPaddleClassic({ vendor: config.paddleVendorId, sandbox: config.paddleSandbox }).then(
      (paddle) => {
        paddle.Checkout.open({
          override: url,
          locale,
          successCallback: () => loadManageSubscription(),
          closeCallback: () => {
            data.inProgress = false;
          },
        });
      },
      () => onRequestFailed('Updating payment method failed.'),
    );
  }

  function restart() {
    data.inProgress = true;
    data.errorMessage = '';
    postForm(`${manageSubscriptionUrl}/${data.hubId}/resume`, {}, { headers: authHeaders() }).then(
      () => {
        data.restartModal.open = false;
        data.shouldTransferToHub = !!data.returnUrl;
        loadManageSubscription();
      },
      (error) => onManageRequestFailed(error, 'Updating subscription failed.'),
    );
  }

  function cancel() {
    data.inProgress = true;
    data.errorMessage = '';
    // a stale transfer intent from an earlier action must not redirect after this refresh
    data.shouldTransferToHub = false;
    postForm(`${manageSubscriptionUrl}/${data.hubId}/cancel`, {}, { headers: authHeaders() }).then(() => {
      data.cancelModal.open = false;
      loadManageSubscriptionDetails();
    }, onCancelFailed);
  }

  /** Reads the subscription again, because a request that failed or timed out can still have cancelled it. */
  function onCancelFailed() {
    const message = 'Canceling subscription failed.';
    getSubscription().then(
      (subscription) => {
        if (subscription.status === 'CANCELLED') {
          data.cancelModal.open = false;
          onLoadSubscriptionSucceeded(subscription);
        } else {
          setDetails(subscription);
          onRequestFailed(message);
        }
      },
      (error) => onLoadSubscriptionFailed(error, message),
    );
  }

  function openChangeSeatsModal() {
    data.quantity = data.details!.seats;
    data.changeSeatsModal.quoted = false;
    data.changeSeatsModal.nextPayment = null;
    data.changeSeatsModal.invoicePreview = null;
    data.changeSeatsModal.confirmation = false;
    data.changeSeatsModal.open = true;
  }

  /** Any way of leaving the change-seats dialog without a confirmed change: the seats go back to the subscription's. */
  function cancelChangeSeats() {
    if (data.details) {
      data.quantity = data.details.seats;
    }
    data.changeSeatsModal.open = false;
  }

  function askForChangeSeatsConfirmation() {
    if (!formValid(refs.form.value, (message) => (data.errorMessage = message))) {
      return;
    }
    data.changeSeatsModal.confirmation = true;
    data.inProgress = true;
    data.errorMessage = '';
    postForm<{ next_payment: { date: string } | null; prorated_amount: number | null }>(
      `${manageSubscriptionUrl}/${data.hubId}/seats/preview`,
      { quantity: data.quantity },
      { headers: authHeaders(), response: 'json' },
    ).then(
      (preview) => {
        data.changeSeatsModal.quoted = true;
        data.changeSeatsModal.nextPayment = preview.next_payment;
        data.changeSeatsModal.invoicePreview = preview.prorated_amount != null ? (preview as unknown as InvoicePreview) : null;
        data.errorMessage = '';
        data.inProgress = false;
      },
      (error) => onManageRequestFailed(error, 'Calculating price failed.'),
    );
  }

  function changeQuantity() {
    data.inProgress = true;
    data.errorMessage = '';
    // closing the dialog resets the field before the request below goes out
    const quantity = data.quantity;
    // an earlier change the page stopped waiting for may have been linked since, which moves the billing to compare with
    const baseline = afterBillingLinked
      ? getBillingSession().then(({ billingId }) => {
          linkedBillingId = billingId;
        })
      : Promise.resolve();
    baseline
      .then(() => postForm(`${manageSubscriptionUrl}/${data.hubId}/seats`, { quantity }, { headers: authHeaders() }))
      .then(
        () => {
          data.changeSeatsModal.open = false;
          afterBillingChange(data.details!.processor === 'ESPOCRM', loadManageSubscriptionDetails);
        },
        (error) => onManageRequestFailed(error, 'Updating subscription failed.'),
      );
  }

  function refreshToken() {
    data.needsTokenRefresh = true;
    data.inProgress = true;
    data.errorMessage = '';
    request<string>({
      method: 'GET',
      url: getLicenseUrl,
      query: { session: data.session, legacy: data.tokenTransfer === 'queryParam' },
      response: 'text',
    }).then((token) => {
      data.token = token;
      data.needsTokenRefresh = false;
      data.errorMessage = '';
      data.inProgress = false;
      if (data.shouldTransferToHub) {
        transferTokenToHub();
      }
    }, onLicenseFailed);
  }

  function transferTokenToHub() {
    let url: URL;
    try {
      url = new URL(data.returnUrl!);
    } catch {
      console.error('Invalid return URL:', data.returnUrl);
      return;
    }
    if (data.tokenTransfer === 'queryParam') {
      url.searchParams.set('token', data.token!);
    } else if (data.tokenTransfer === 'session') {
      // hand the Hub the billing session id instead; it resolves the license itself
      url.searchParams.set('session', data.session!);
    } else {
      console.error('Unknown token transfer method:', data.tokenTransfer);
      return;
    }
    location.href = url.href;
  }

  return {
    data,
    start,
    lookupCustomer,
    createSession,
    checkout,
    loadInvoicePrice,
    setInvoiceQuantity,
    changeInvoiceQuantity,
    onInvoiceQuantityChanged,
    openInvoiceCheckoutModal,
    onInvoiceCheckoutModalClosed,
    startInvoiceCheckout,
    onInvoiceCaptchaVerified,
    onInvoiceCaptchaFailed,
    updatePaymentMethod,
    restart,
    cancel,
    openChangeSeatsModal,
    cancelChangeSeats,
    askForChangeSeatsConfirmation,
    changeQuantity,
    retryLicense,
    transferTokenToHub,
  };
}

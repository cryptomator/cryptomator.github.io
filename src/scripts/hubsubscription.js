"use strict";

const BILLING_SESSION_URL = API_BASE_URL + '/billing/session';
const BILLING_CUSTOMER_URL = API_BASE_URL + '/billing/customers/by-hub-id';
const CARD_CHECKOUT_URL = API_BASE_URL + '/billing/paddle/checkout';
const INVOICE_CHECKOUT_URL = API_BASE_URL + '/billing/espocrm/checkout';
const INVOICE_PRICE_URL = API_BASE_URL + '/billing/espocrm/checkout/price';
const CHECKOUT_CONTEXT_URL = API_BASE_URL + '/billing/espocrm/checkout/context';
const MANAGE_SUBSCRIPTION_BASE_URL = API_BASE_URL + '/billing/manage/subscription';
const HUB_TERMS_URL = API_BASE_URL + '/billing/hub-terms';
const GET_LICENSE_URL = API_BASE_URL + '/licenses/hub';

// EspoCRM holds more than one account for these details, and only sales can merge them.
const DUPLICATE_RECORD_ERROR = 'We already hold a record for these billing details. Please contact us so we can complete your purchase.';

const MANUAL_PURCHASE_ERROR = 'We cannot complete this purchase automatically. Please contact us and we will finish it for you.';

// Paddle's checkout completes before its payment webhook links the session to the new billing, so the license
// answers 404 for a few seconds.
const LICENSE_POLL_ATTEMPTS = 20;
const LICENSE_POLL_DELAY_MS = 3000;

class HubSubscription {

  constructor(form, subscriptionData, searchParams) {
    this._form = form;
    this._subscriptionData = subscriptionData;
    this._subscriptionData.oldLicense = searchParams.get('oldLicense');
    if (this._subscriptionData.oldLicense) {
      this._subscriptionData.hubId = this.extractHubId(this._subscriptionData.oldLicense);
      if (!this._subscriptionData.hubId) {
        this._subscriptionData.oldLicense = null;
      }
    }
    this._subscriptionData.hubId = this._subscriptionData.hubId ?? searchParams.get('hub_id');
    let returnUrl = searchParams.get('return_url');
    if (returnUrl) {
      this._subscriptionData.returnUrl = returnUrl;
    }
    // Capture the Hub's `token_transfer` value (how the license should be delivered) so it can be stored in
    // the billing session.
    this._subscriptionData.tokenTransfer = searchParams.get('token_transfer') ?? 'queryParam';
    this._subscriptionData.session = searchParams.get('session');
    this._invoicePriceRequestId = 0;
    this._awaitingInvoiceCaptcha = false;
    if (this._subscriptionData.session) {
      // We returned from the confirmation link (/hub/billing?session=<id>): resolve the verified
      // billing session and continue into the manage or checkout flow.
      this._subscriptionData.state = 'LOADING';
      this.loadBillingSession();
    } else if (this._subscriptionData.hubId && this._subscriptionData.hubId.length > 0 && this._subscriptionData.returnUrl && this._subscriptionData.returnUrl.length > 0) {
      // Opened from the Hub without a verified session yet: ask the customer to request a
      // confirmation link before we can manage their subscription or check out.
      this._subscriptionData.state = 'CREATE_SESSION';
    }
  }

  // Paddle Billing and Paddle Classic both install themselves as window.Paddle, so each loads only when a flow needs it.
  paddle() {
    this._paddle ??= $.ajax({
      url: 'https://cdn.paddle.com/paddle/v2/paddle.js',
      cache: true,
      dataType: 'script'
    }).then(() => {
      if (PADDLE_ENABLE_SANDBOX) {
        window.Paddle.Environment.set('sandbox');
      }
      window.Paddle.Initialize({
        token: PADDLE_TOKEN,
        eventCallback: data => {
          if (data.name == "checkout.completed") {
            this.onCheckoutSucceeded(LICENSE_POLL_ATTEMPTS);
          } else if (data.name == "checkout.closed" && this._subscriptionData.state !== 'CHECKOUT_SUCCESS') {
            this._subscriptionData.inProgress = false;
          }
        }
      });
      return window.Paddle;
    });
    return this._paddle;
  }

  paddleClassic() {
    this._paddleClassic ??= $.ajax({
      url: 'https://cdn.paddle.com/paddle/paddle.js',
      cache: true,
      dataType: 'script'
    }).then(() => {
      if (PADDLE_ENABLE_SANDBOX) {
        window.Paddle.Environment.set('sandbox');
      }
      window.Paddle.Setup({ vendor: PADDLE_VENDOR_ID });
      return window.Paddle;
    });
    return this._paddleClassic;
  }

  extractHubId(license) {
    try {
      let base64 = license.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(base64)).jti;
    } catch (e) {
      console.error('Failed to parse hub token:', e);
      return null;
    }
  }

  authHeaders() {
    return { Authorization: 'Bearer ' + this._subscriptionData.session };
  }

  loadCheckoutPrerequisites() {
    this.loadTerms(() => {
      if (this._subscriptionData.terms.self_service === false) {
        this._subscriptionData.state = 'CONTRACT_BILLING';
        this._subscriptionData.errorMessage = '';
        this._subscriptionData.inProgress = false;
        return;
      }
      // starts the Paddle.js download while the checkout context loads
      this.paddle();
      this.loadCheckoutContext(() => {
        this.loadPrice(() => {
          this._subscriptionData.state = 'NEW_CUSTOMER';
          this._subscriptionData.errorMessage = '';
          this._subscriptionData.inProgress = false;
        });
      });
    });
  }

  loadManageSubscription() {
    // A reload keeps the loaded terms because the terms endpoint answers a dead session with 400. That failure would
    // end the load before the subscription details, whose 401 sends the customer to request a new confirmation link.
    if (this._subscriptionData.terms) {
      this.loadManageContext();
    } else {
      this.loadTerms(() => this.loadManageContext());
    }
  }

  loadManageContext() {
    // the change-seats stepper bounds itself by the same seat range the checkout uses
    this.loadCheckoutContext(() => this.loadManageSubscriptionDetails(), () => this.loadManageSubscriptionDetails());
  }

  loadManageSubscriptionDetails() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}`,
      type: 'GET',
      headers: this.authHeaders()
    }).done(data => {
      this.onLoadSubscriptionSucceeded(data);
    }).fail(xhr => {
      this.onLoadSubscriptionFailed(xhr.status, 'Loading subscription failed.');
    });
  }

  onLoadSubscriptionSucceeded(data) {
    this._subscriptionData.details = {
      processor: data.processor,
      status: data.status,
      seats: data.seats,
      current_period_end: data.current_period_end,
      // the api reports a Paddle Billing pause as PAUSED as soon as it is scheduled for the period's end,
      // so a period still running tells a scheduled pause from one in effect
      pauseScheduled: data.processor === 'PADDLE' && data.status === 'PAUSED' && new Date(data.current_period_end) > new Date()
    };
    this._subscriptionData.quantity = data.seats;
    this._subscriptionData.state = 'EXISTING_CUSTOMER';
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
    this.refreshToken();
  }

  onLoadSubscriptionFailed(status, error) {
    if (status == 401) {
      this._subscriptionData.state = 'CREATE_SESSION';
      this._subscriptionData.errorMessage = '';
    } else if (status == 404 && this._subscriptionData.returnUrl) {
      this.loadCheckoutPrerequisites();
      return;
    } else if (status == 404) {
      this._subscriptionData.state = 'MISSING_PARAMS';
      this._subscriptionData.errorMessage = '';
    } else {
      // A transient fault leaves the session valid, so another confirmation link would change nothing.
      this.onLoadFailed(error);
      return;
    }
    this._subscriptionData.inProgress = false;
  }

  loadBillingSession() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: BILLING_SESSION_URL + '/' + encodeURIComponent(this._subscriptionData.session),
      type: 'GET'
    }).done(data => {
      this.onLoadBillingSessionSucceeded(data);
    }).fail(xhr => {
      this.onLoadBillingSessionFailed(xhr.status, 'Loading billing session failed.');
    });
  }

  onLoadBillingSessionSucceeded(data) {
    this._subscriptionData.hubId = data.hubId;
    this._subscriptionData.email = data.email;
    this._subscriptionData.returnUrl = data.returnUrl;
    this._subscriptionData.tokenTransfer = data.tokenTransfer;
    this._subscriptionData.errorMessage = '';
    // The session is verified; a session already linked to a billing manages it (the manage endpoints
    // only accept linked sessions), an unlinked one belongs to a new customer heading into checkout.
    if (data.billingId) {
      this.loadManageSubscription();
    } else {
      this.loadCheckoutPrerequisites();
    }
  }

  onLoadBillingSessionFailed(status, error) {
    if (status == 404) {
      this._subscriptionData.state = 'LINK_EXPIRED';
      this._subscriptionData.errorMessage = '';
    } else if (this._subscriptionData.hubId) {
      this._subscriptionData.state = 'CREATE_SESSION';
      this._subscriptionData.errorMessage = error;
    } else {
      this._subscriptionData.state = 'MISSING_PARAMS';
      this._subscriptionData.errorMessage = '';
    }
    this._subscriptionData.inProgress = false;
  }

  lookupCustomer() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    // First challenge (from /billing/customers/challenge) gates this lookup: it tells us whether
    // the Hub is already linked to a customer before we ask for a confirmation link.
    $.ajax({
      url: BILLING_CUSTOMER_URL + '/' + encodeURIComponent(this._subscriptionData.hubId),
      type: 'GET',
      data: {
        captcha: this._subscriptionData.captcha
      }
    }).done(data => {
      this.onLookupCustomerSucceeded(data);
    }).fail(xhr => {
      this.onLookupCustomerFailed(xhr.status, 'Looking up your subscription failed.');
    });
  }

  onLookupCustomerSucceeded(data) {
    // The Hub is already linked to a customer: the API returns their redacted email so we can
    // show where the confirmation link will be sent without revealing the full address.
    this._subscriptionData.redactedEmail = data.email;
    this._subscriptionData.needsEmail = false;
    this._subscriptionData.lookupDone = true;
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
  }

  onLookupCustomerFailed(status, error) {
    // 404 means the Hub is not linked to a customer yet: ask for the purchase email. Any other
    // failure falls back to the same manual entry (the lookup captcha solves only once, so a
    // transient failure cannot re-trigger the lookup, and for a known hub the server ignores the
    // entered address and mails the one on file) — but keeps the error visible.
    this._subscriptionData.inProgress = false;
    this._subscriptionData.needsEmail = true;
    this._subscriptionData.redactedEmail = null;
    this._subscriptionData.lookupDone = true;
    this._subscriptionData.errorMessage = status == 404 ? '' : error;
  }

  createSession() {
    if (!$(this._form)[0].checkValidity()) {
      this.showInvalidFields();
      return;
    }

    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    let body = {
      hubId: this._subscriptionData.hubId,
      returnUrl: this._subscriptionData.returnUrl,
      tokenTransfer: this._subscriptionData.tokenTransfer,
      verificationLinkTarget: 'billing',
      captcha: this._subscriptionData.captcha
    };
    if (this._subscriptionData.email) {
      body.email = this._subscriptionData.email;
    }
    $.ajax({
      url: BILLING_SESSION_URL,
      type: 'POST',
      contentType: 'application/json',
      data: JSON.stringify(body)
    }).done(_ => {
      this.onCreateSessionSucceeded();
    }).fail(xhr => {
      this.onCreateSessionFailed('Requesting confirmation link failed.');
    });
  }

  onCreateSessionSucceeded() {
    this._subscriptionData.state = 'CREATE_SESSION_SUCCESS';
    this._subscriptionData.inProgress = false;
    this._subscriptionData.errorMessage = '';
  }

  onCreateSessionFailed(error) {
    this._subscriptionData.inProgress = false;
    this._subscriptionData.errorMessage = error;
  }

  loadTerms(continueHandler) {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: HUB_TERMS_URL,
      type: 'GET',
      data: {
        hub_id: this._subscriptionData.hubId,
        session: this._subscriptionData.session
      }
    }).done(data => {
      this.onLoadTermsSucceeded(data);
      continueHandler();
    }).fail(() => {
      this.onLoadFailed('Loading billing terms failed.');
    });
  }

  onLoadTermsSucceeded(data) {
    this._subscriptionData.terms = data;
    this._subscriptionData.quantity = data.seats ?? this._subscriptionData.quantity;
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
  }

  // While the page is still on the spinner there is no screen to fall back to, so the failure gets its own
  // screen. The loaders also re-run from the rendered manage screen, where the error belongs inline instead
  // of replacing it.
  onLoadFailed(error) {
    if (this._subscriptionData.state === 'LOADING') {
      this._subscriptionData.state = 'LOAD_FAILED';
    }
    this._subscriptionData.errorMessage = error;
    this._subscriptionData.inProgress = false;
  }

  loadPrice(continueHandler) {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    let isManaged = this._subscriptionData.terms.managed;
    let yearlyPriceId = isManaged ? PADDLE_HUB_MANAGED_YEARLY_PRICE_ID : PADDLE_HUB_SELF_HOSTED_YEARLY_PRICE_ID;
    let monthlyPriceId = isManaged ? PADDLE_HUB_MANAGED_MONTHLY_PRICE_ID : PADDLE_HUB_SELF_HOSTED_MONTHLY_PRICE_ID;
    // Paddle refuses a quantity below the Hub prices' minimum, which the seat range's minimum meets, so quote that
    // and read the unit totals
    let quantity = this._subscriptionData.checkoutContext.quantity_min;
    this.paddle().then(paddle => paddle.PricePreview({
      items: [yearlyPriceId, monthlyPriceId].map(priceId => ({ priceId: priceId, quantity: quantity }))
    })).then(result => {
      this.onLoadPriceSucceeded(result.data, yearlyPriceId, monthlyPriceId);
      continueHandler();
    }).catch(() => {
      this.onLoadFailed('Loading price failed.');
    });
  }

  onLoadPriceSucceeded(data, yearlyPriceId, monthlyPriceId) {
    let currency = data.currencyCode;
    let unitPrice = priceId => {
      let unitTotals = data.details.lineItems.find(item => item.price.id == priceId).unitTotals;
      return { net: parsePaddleAmount(unitTotals.subtotal, currency), gross: parsePaddleAmount(unitTotals.total, currency) };
    };
    let yearlyPrice = unitPrice(yearlyPriceId);
    let monthlyPrice = unitPrice(monthlyPriceId);
    this._subscriptionData.yearlyPlanPrice = this.calculateYearlyPlanPrice(yearlyPrice, currency);
    this._subscriptionData.monthlyPlanPrice = {
      netAmount: monthlyPrice.net,
      grossAmount: monthlyPrice.gross,
      currency: currency
    };
    this._subscriptionData.savingsPercent = Math.round((1 - yearlyPrice.net / (monthlyPrice.net * 12)) * 100);
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
  }

  calculateYearlyPlanPrice(yearlyPrice, currency) {
    let taxRate = yearlyPrice.gross / yearlyPrice.net;
    let netAmount = (this._subscriptionData.terms.unit_price ?? yearlyPrice.net) / 12;
    return {
      netAmount: netAmount,
      grossAmount: netAmount * taxRate,
      currency: currency
    };
  }

  selectedPriceId() {
    let isManaged = this._subscriptionData.terms.managed;
    let isMonthly = this._subscriptionData.billingInterval === 'monthly';
    if (isManaged) {
      return isMonthly ? PADDLE_HUB_MANAGED_MONTHLY_PRICE_ID : PADDLE_HUB_MANAGED_YEARLY_PRICE_ID;
    } else {
      return isMonthly ? PADDLE_HUB_SELF_HOSTED_MONTHLY_PRICE_ID : PADDLE_HUB_SELF_HOSTED_YEARLY_PRICE_ID;
    }
  }

  checkout(locale) {
    if (!$(this._form)[0].checkValidity()) {
      this.showInvalidFields();
      return;
    }

    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    this.customCheckout(this.selectedPriceId(), locale);
    // refresh the card captcha for a potential retry; it is the only altcha element rendered
    // while the card method is selected
    this._form.querySelector('altcha-widget')?.reset();
  }

  customCheckout(priceId, locale) {
    $.ajax({
      url: CARD_CHECKOUT_URL,
      type: 'POST',
      data: {
        captcha: this._subscriptionData.cardCaptcha,
        hub_id: this._subscriptionData.hubId,
        price_id: priceId,
        quantity: this._subscriptionData.quantity,
        session: this._subscriptionData.session
      }
    }).done(data => {
      this.openPaddleCheckout(data.transaction_id, locale);
    }).fail(xhr => {
      this.onPostFailed(this.cardCheckoutError(xhr.status));
    });
  }

  cardCheckoutError(status) {
    if (status === 409) {
      return MANUAL_PURCHASE_ERROR;
    }
    return 'Checkout failed.';
  }

  openPaddleCheckout(transactionId, locale) {
    this.paddle().then(paddle => {
      paddle.Checkout.open({
        settings: { locale: locale, allowLogout: false },
        transactionId: transactionId,
        customer: { email: this._subscriptionData.email }
      });
    });
  }

  invoiceProductId() {
    return this._subscriptionData.terms.managed ? ESPOCRM_HUB_MANAGED_PRODUCT_ID : ESPOCRM_HUB_SELF_HOSTED_PRODUCT_ID;
  }

  loadInvoicePrice() {
    if (!this.invoiceProductId()) {
      return;
    }
    // Keep the previous price visible (dimmed) while reloading, so the summary doesn't jump on seat changes.
    this._subscriptionData.invoicePriceLoading = true;
    this._subscriptionData.invoicePriceError = false;
    // Stale-response guard: only the latest request may populate the summary after rapid seat changes.
    let requestId = ++this._invoicePriceRequestId;
    $.ajax({
      url: INVOICE_PRICE_URL,
      type: 'GET',
      data: {
        hub_id: this._subscriptionData.hubId,
        product_id: this.invoiceProductId(),
        quantity: this._subscriptionData.quantity,
        session: this._subscriptionData.session
      }
    }).done(data => {
      if (requestId === this._invoicePriceRequestId) {
        this._subscriptionData.invoicePrice = data;
        this._subscriptionData.invoicePriceLoading = false;
      }
    }).fail(_ => {
      if (requestId === this._invoicePriceRequestId) {
        this._subscriptionData.invoicePrice = null;
        this._subscriptionData.invoicePriceError = true;
        this._subscriptionData.invoicePriceLoading = false;
      }
    });
  }

  clampInvoiceQuantity(quantity) {
    let context = this._subscriptionData.checkoutContext;
    this._subscriptionData.quantity = Math.min(context.quantity_max, Math.max(context.quantity_min, quantity || context.quantity_min));
  }

  setInvoiceQuantity(quantity) {
    this.clampInvoiceQuantity(quantity);
    this.loadInvoicePrice();
  }

  changeInvoiceQuantity(delta) {
    this.setInvoiceQuantity(parseInt(this._subscriptionData.quantity, 10) + delta);
  }

  openInvoiceCheckoutModal() {
    if (!this.invoiceFieldsValid()) {
      this.showInvalidFields();
      return;
    }
    this._subscriptionData.errorMessage = '';
    this._awaitingInvoiceCaptcha = false;
    this._subscriptionData.invoiceCheckoutModal.open = true;
    this.loadInvoicePrice();
  }

  // The purchase bills a returning customer to the account already on file, so the page shows those details
  // instead of collecting ones the purchase discards.
  loadCheckoutContext(continueHandler, failureHandler) {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: CHECKOUT_CONTEXT_URL,
      type: 'GET',
      data: {
        hub_id: this._subscriptionData.hubId,
        session: this._subscriptionData.session
      }
    }).done(data => {
      this.onLoadCheckoutContextSucceeded(data);
      continueHandler();
    }).fail(xhr => {
      if (failureHandler) {
        failureHandler();
      } else {
        this.onLoadFailed(this.checkoutContextError(xhr.status));
      }
    });
  }

  checkoutContextError(status) {
    if (status === 409) {
      return DUPLICATE_RECORD_ERROR;
    }
    return 'Loading the checkout options failed.';
  }

  onLoadCheckoutContextSucceeded(data) {
    this._subscriptionData.checkoutContext = data;
    this.clampInvoiceQuantity(this._subscriptionData.quantity);
    let details = data.billing_details;
    if (details) {
      // an account may carry no VAT id or no address, and the form binds strings
      this._subscriptionData.invoice = {
        account_name: details.account_name ?? '',
        vat_id: details.vat_id ?? '',
        address_street: details.address_street ?? '',
        address_postal_code: details.address_postal_code ?? '',
        address_city: details.address_city ?? '',
        address_country: details.address_country ?? '',
        invoice_email: this._subscriptionData.invoice.invoice_email
      };
    }
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
  }

  showInvalidFields() {
    $(this._form).find(':input').addClass('show-invalid');
    this._subscriptionData.errorMessage = 'Please fill in all required fields.';
  }

  // Excludes the altcha widget's internal checkbox, whose checked state is mid-flight while the
  // buy button re-solves a challenge.
  invoiceFieldsValid() {
    return $(this._form).find(':input').toArray().filter(el => !el.closest('altcha-widget')).every(el => el.checkValidity());
  }

  startInvoiceCheckout() {
    if (!this.invoiceFieldsValid()) {
      this.showInvalidFields();
      return;
    }
    // Challenges expire server-side within a minute, so solve one fresh at buy time; the widget's
    // verified event then triggers onInvoiceCaptchaVerified() with the new payload. The modal's
    // widget is the only altcha element rendered while the invoice method is selected.
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    this._awaitingInvoiceCaptcha = true;
    let captchaWidget = this._form.querySelector('altcha-widget');
    captchaWidget?.reset();
    captchaWidget?.verify();
  }

  // One-shot: altcha's reset() does not abort an in-flight solve, so a stale solve and the fresh
  // one can both fire a verified event — only the first may trigger the checkout, and only while
  // the modal is still open (a solve settling after cancel must not buy anything).
  onInvoiceCaptchaVerified() {
    if (!this._subscriptionData.invoiceCheckoutModal.open) {
      this._awaitingInvoiceCaptcha = false;
      return;
    }
    if (!this._awaitingInvoiceCaptcha) {
      return;
    }
    this._awaitingInvoiceCaptcha = false;
    this.invoiceCheckout();
  }

  invoiceCheckout() {
    if (!this.invoiceFieldsValid()) {
      this.showInvalidFields();
      this._subscriptionData.inProgress = false;
      return;
    }

    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    let invoice = this._subscriptionData.invoice;
    $.ajax({
      url: INVOICE_CHECKOUT_URL,
      type: 'POST',
      data: {
        captcha: this._subscriptionData.invoiceCaptcha,
        hub_id: this._subscriptionData.hubId,
        product_id: this.invoiceProductId(),
        quantity: this._subscriptionData.quantity,
        session: this._subscriptionData.session,
        account_name: invoice.account_name,
        vat_id: invoice.vat_id,
        address_street: invoice.address_street,
        address_postal_code: invoice.address_postal_code,
        address_city: invoice.address_city,
        address_country: invoice.address_country,
        invoice_email: invoice.invoice_email
      }
    }).done(_ => {
      this.onCheckoutSucceeded();
    }).fail(xhr => {
      this.onPostFailed(this.invoiceCheckoutError(xhr.status));
    });
  }

  invoiceCheckoutError(status) {
    if (status === 409) {
      return MANUAL_PURCHASE_ERROR;
    }
    // The account on file supplies the billing details, and this form shows them read-only, so nothing the
    // customer can reach here explains the refusal.
    if (status === 400 && this._subscriptionData.checkoutContext?.billing_details) {
      return MANUAL_PURCHASE_ERROR;
    }
    return 'Creating subscription failed.';
  }

  onCheckoutSucceeded(licenseAttempts = 1) {
    this._subscriptionData.state = 'CHECKOUT_SUCCESS';
    this._subscriptionData.invoiceCheckoutModal.open = false;
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.inProgress = false;
    this._subscriptionData.shouldTransferToHub = !!this._subscriptionData.returnUrl;
    this.refreshToken(licenseAttempts);
  }

  onPostFailed(error) {
    this._subscriptionData.errorMessage = error;
    this._subscriptionData.inProgress = false;
  }

  updatePaymentMethod(locale) {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    this._subscriptionData.shouldTransferToHub = false;
    let isPaddleBilling = this._subscriptionData.details.processor === 'PADDLE';
    // Paddle Billing links to its customer portal, whose tab must open within the click for popup blockers to allow it
    let portal = isPaddleBilling ? window.open('', '_blank') : null;
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}/payment-method`,
      type: 'GET',
      headers: this.authHeaders()
    }).done(data => {
      if (isPaddleBilling) {
        this.openCustomerPortal(portal, data.url);
      } else {
        this.openPaymentMethodCheckout(data.url, locale);
      }
    }).fail(xhr => {
      portal?.close();
      this.onPutFailed(xhr.status, 'Updating payment method failed.');
    });
  }

  openCustomerPortal(portal, url) {
    if (portal) {
      portal.opener = null;
      portal.location.href = url;
    } else {
      location.href = url;
    }
    this._subscriptionData.inProgress = false;
  }

  openPaymentMethodCheckout(url, locale) {
    this.paddleClassic().then(paddle => {
      paddle.Checkout.open({
        override: url,
        locale: locale,
        successCallback: _ => this.loadManageSubscription(),
        closeCallback: () => {
          this._subscriptionData.inProgress = false;
        }
      });
    }, () => {
      this.onPostFailed('Updating payment method failed.');
    });
  }

  pause() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    // a stale transfer intent from an earlier action must not redirect after this refresh
    this._subscriptionData.shouldTransferToHub = false;
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}/pause`,
      type: 'POST',
      headers: this.authHeaders()
    }).done(_ => {
      this.loadManageSubscription();
    }).fail(xhr => {
      this.onPutFailed(xhr.status, 'Updating subscription failed.');
    });
  }

  askForRestartConfirmation() {
    this._subscriptionData.restartModal.open = true;
  }

  restart() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}/resume`,
      type: 'POST',
      headers: this.authHeaders()
    }).done(_ => {
      this._subscriptionData.restartModal.open = false;
      this._subscriptionData.shouldTransferToHub = !!this._subscriptionData.returnUrl;
      this.loadManageSubscription();
    }).fail(xhr => {
      this.onPutFailed(xhr.status, 'Updating subscription failed.');
    });
  }

  openChangeSeatsModal() {
    this._subscriptionData.quantity = this._subscriptionData.details.seats;
    this._subscriptionData.changeSeatsModal.quoted = false;
    this._subscriptionData.changeSeatsModal.nextPayment = null;
    this._subscriptionData.changeSeatsModal.invoicePreview = null;
    this._subscriptionData.changeSeatsModal.confirmation = false;
    this._subscriptionData.changeSeatsModal.open = true;
  }

  askForChangeSeatsConfirmation() {
    if (!$(this._form)[0].checkValidity()) {
      this.showInvalidFields();
      return;
    }

    this._subscriptionData.changeSeatsModal.confirmation = true;
    this.previewChangeQuantity();
  }

  previewChangeQuantity() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}/seats/preview`,
      type: 'POST',
      headers: this.authHeaders(),
      data: {
        quantity: this._subscriptionData.quantity
      }
    }).done(data => {
      this._subscriptionData.changeSeatsModal.quoted = true;
      this._subscriptionData.changeSeatsModal.nextPayment = data.next_payment;
      this._subscriptionData.changeSeatsModal.invoicePreview = data.prorated_amount != null ? data : null;
      this._subscriptionData.errorMessage = '';
      this._subscriptionData.inProgress = false;
    }).fail(xhr => {
      this.onPutFailed(xhr.status, 'Calculating price failed.');
    });
  }

  changeQuantity() {
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: `${MANAGE_SUBSCRIPTION_BASE_URL}/${this._subscriptionData.hubId}/seats`,
      type: 'POST',
      headers: this.authHeaders(),
      data: {
        quantity: this._subscriptionData.quantity
      }
    }).done(_ => {
      this._subscriptionData.changeSeatsModal.open = false;
      this._subscriptionData.shouldTransferToHub = !!this._subscriptionData.returnUrl;
      this.loadManageSubscription();
    }).fail(xhr => {
      this.onPutFailed(xhr.status, 'Updating subscription failed.');
    });
  }

  onPutFailed(status, error) {
    if (status == 401) {
      this._subscriptionData.state = 'CREATE_SESSION';
    }
    this._subscriptionData.errorMessage = error;
    this._subscriptionData.inProgress = false;
  }

  refreshToken(attempts = 1) {
    this._subscriptionData.needsTokenRefresh = true;
    this._subscriptionData.inProgress = true;
    this._subscriptionData.errorMessage = '';
    $.ajax({
      url: GET_LICENSE_URL,
      type: 'GET',
      data: {
        session: this._subscriptionData.session,
        legacy: this._subscriptionData.tokenTransfer === 'queryParam'
      }
    }).done(token => {
      this._subscriptionData.token = token;
      this._subscriptionData.needsTokenRefresh = false;
      this._subscriptionData.errorMessage = '';
      this._subscriptionData.inProgress = false;
      if (this._subscriptionData.shouldTransferToHub) {
        this.transferTokenToHub();
      }
    }).fail(xhr => {
      if (xhr.status === 404 && attempts > 1) {
        setTimeout(() => this.refreshToken(attempts - 1), LICENSE_POLL_DELAY_MS);
        return;
      }
      this._subscriptionData.errorMessage = 'Refreshing license failed.';
      this._subscriptionData.needsTokenRefresh = false;
      this._subscriptionData.inProgress = false;
    });
  }

  transferTokenToHub() {
    if (this._subscriptionData.tokenTransfer === 'queryParam') {
      location.href = this._subscriptionData.returnUrl + '?token=' + encodeURIComponent(this._subscriptionData.token);
    } else if (this._subscriptionData.tokenTransfer === 'session') {
      // Hand the Hub the billing session id instead; it resolves the license itself.
      location.href = this._subscriptionData.returnUrl + '?session=' + encodeURIComponent(this._subscriptionData.session);
    } else {
      console.error('Unknown token transfer method:', this._subscriptionData.tokenTransfer);
    }
  }

}

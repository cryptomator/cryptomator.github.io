import { loadScript } from './load-script';

const BILLING_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js';
const CLASSIC_URL = 'https://cdn.paddle.com/paddle/paddle.js';

export interface PaddleEvent {
  name?: string;
  /** The checkout's amounts, unlike a price preview's, are numbers in the currency's main unit. */
  data?: { currency_code: string; totals: { tax: number; total: number } };
}

interface Money {
  subtotal: string;
  total: string;
}

export interface PricePreviewLineItem {
  price: { id: string };
  totals: Money;
  unitTotals: Money;
  formattedTotals: Money;
}

export interface PricePreviewResult {
  data: { currencyCode: string; details: { lineItems: PricePreviewLineItem[] } };
}

export interface PaddleBilling {
  Environment: { set(environment: string): void };
  Initialize(options: { token: string; eventCallback?: (event: PaddleEvent) => void }): void;
  PricePreview(request: { items: { priceId: string; quantity: number }[] }): Promise<PricePreviewResult>;
  Checkout: { open(options: Record<string, unknown>): void };
}

export interface PaddleClassic {
  Environment: { set(environment: string): void };
  Setup(options: { vendor: number }): void;
  Checkout: { open(options: Record<string, unknown>): void };
}

declare global {
  interface Window {
    Paddle?: unknown;
  }
}

// Paddle Billing and Paddle Classic both install themselves as window.Paddle, so each loads only when a flow needs
// it, and each keeps the object its own script installed.
let billing: Promise<PaddleBilling> | undefined;
let classic: Promise<PaddleClassic> | undefined;

/** Runs `init` once the script has loaded; a failed load or init clears the cache, so the next call tries again. */
function loadOnce<T>(cached: Promise<T> | undefined, url: string, init: () => T, clear: () => void): Promise<T> {
  if (cached) {
    return cached;
  }
  return loadScript(url)
    .then(init)
    .catch((error) => {
      clear();
      throw error;
    });
}

/** Loads and initializes Paddle Billing once per document. Paddle takes one event callback, so the flow that owns Paddle on the page passes it. */
export function loadPaddleBilling({
  token,
  sandbox,
  eventCallback,
}: {
  token: string;
  sandbox: boolean;
  eventCallback?: (event: PaddleEvent) => void;
}): Promise<PaddleBilling> {
  billing = loadOnce(
    billing,
    BILLING_URL,
    () => {
      const paddle = window.Paddle as PaddleBilling;
      if (sandbox) {
        paddle.Environment.set('sandbox');
      }
      paddle.Initialize(eventCallback ? { token, eventCallback } : { token });
      return paddle;
    },
    () => (billing = undefined),
  );
  return billing;
}

export function loadPaddleClassic({ vendor, sandbox }: { vendor: number; sandbox: boolean }): Promise<PaddleClassic> {
  classic = loadOnce(
    classic,
    CLASSIC_URL,
    () => {
      const paddle = window.Paddle as PaddleClassic;
      if (sandbox) {
        paddle.Environment.set('sandbox');
      }
      paddle.Setup({ vendor });
      return paddle;
    },
    () => (classic = undefined),
  );
  return classic;
}

/** A Paddle Billing price preview answers amounts as strings in the currency's smallest unit, e.g. cents for EUR. */
export function parsePaddleAmount(amount: string, currencyCode: string): number {
  const fractionDigits = new Intl.NumberFormat('en', { style: 'currency', currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return Number(amount) / 10 ** fractionDigits;
}

/** The whole months of monthly billing that a year of yearly billing saves. Fewer than two count as 0, because the badge text is plural-only. */
export function monthsFree(yearly: number, monthly: number): number {
  // The tolerance absorbs prices rounded to cents and floating-point division.
  const months = Math.floor(12 - yearly / monthly + 0.01);
  return months > 1 ? months : 0;
}

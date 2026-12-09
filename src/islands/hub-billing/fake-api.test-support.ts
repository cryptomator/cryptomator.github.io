import { vi } from 'vitest';

export interface FakeResponse {
  status?: number;
  body?: unknown;
}

export interface Call {
  method: string;
  url: URL;
  body: string | undefined;
}

type Handler = FakeResponse | ((call: Call) => FakeResponse | Promise<FakeResponse>);

/** Answers fetch by method and path; a path without a route answers 404. */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
    const call = { method: init.method ?? 'GET', url: new URL(input), body: init.body as string | undefined };
    calls.push(call);
    const handler = routes[`${call.method} ${call.url.pathname}`];
    const { status = 200, body } = typeof handler === 'function' ? await handler(call) : (handler ?? { status: 404 });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    routes,
    callsTo: (method: string, path: string) => calls.filter((call) => call.method === method && call.url.pathname === path),
  };
}

/** Runs the promise callbacks the fake answers queued. */
export async function settle() {
  for (let i = 0; i < 50; i++) {
    await Promise.resolve();
  }
}

export const config = {
  apiBaseUrl: 'https://api.test',
  paddleToken: 'test_token',
  paddleSandbox: true,
  paddleVendorId: 42,
  paddleHubSelfHostedYearlyPriceId: 'pri_sh_y',
  paddleHubSelfHostedMonthlyPriceId: 'pri_sh_m',
  paddleHubManagedYearlyPriceId: 'pri_m_y',
  paddleHubManagedMonthlyPriceId: 'pri_m_m',
  espocrmHubSelfHostedProductId: 'prod_sh',
  espocrmHubManagedProductId: 'prod_m',
};

export function paddleStub() {
  return {
    Environment: { set: vi.fn() },
    Initialize: vi.fn(),
    Setup: vi.fn(),
    PricePreview: vi.fn(async ({ items }: { items: { priceId: string }[] }) => ({
      data: {
        currencyCode: 'EUR',
        details: {
          lineItems: items.map(({ priceId }) => {
            const totals = { subtotal: priceId.endsWith('_y') ? '12000' : '1200', total: priceId.endsWith('_y') ? '14280' : '1428' };
            return { price: { id: priceId }, totals, unitTotals: totals, formattedTotals: { subtotal: '', total: `€${Number(totals.total) / 100}` } };
          }),
        },
      },
    })),
    Checkout: { open: vi.fn() },
  };
}

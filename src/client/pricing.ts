import { loadPaddleBilling, monthsFree, parsePaddleAmount } from './paddle';

// Paddle refuses a quantity below the Hub prices' minimum, so the page quotes that and reads the unit totals.
const HUB_MIN_SEATS = 3;

const root = document.querySelector<HTMLElement>('[data-pricing]')!;
const { lang = 'en', paddleToken = '', paddleSandbox, selfHostedYearly = '', selfHostedMonthly = '', managedYearly = '', managedMonthly = '' } = root.dataset;
const monthlyPrices = new Map<string, { amount: number; currency: string }>();

function showPrice() {
  const price = monthlyPrices.get(`${root.dataset.hosting}-${root.dataset.billing}`);
  const text = price ? price.amount.toLocaleString(lang, { style: 'currency', currency: price.currency }) : '…';
  root.querySelectorAll('[data-price]').forEach((element) => (element.textContent = text));
}

for (const key of ['hosting', 'billing'] as const) {
  const buttons = root.querySelectorAll<HTMLElement>(`[data-set-${key}]`);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const value = button.getAttribute(`data-set-${key}`)!;
      root.dataset[key] = value;
      buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      showPrice();
    });
  }
}

loadPaddleBilling({ token: paddleToken, sandbox: paddleSandbox === 'true' })
  .then((paddle) =>
    paddle.PricePreview({
      items: [selfHostedYearly, selfHostedMonthly, managedYearly, managedMonthly].map((priceId) => ({ priceId, quantity: HUB_MIN_SEATS })),
    }),
  )
  .then((result) => {
    const currency = result.data.currencyCode;
    const unitPrice = (priceId: string) => {
      const item = result.data.details.lineItems.find((lineItem) => lineItem.price.id === priceId);
      return item ? parsePaddleAmount(item.unitTotals.subtotal, currency) : undefined;
    };
    for (const [key, priceId, months] of [
      ['self-hosted-yearly', selfHostedYearly, 12],
      ['self-hosted-monthly', selfHostedMonthly, 1],
      ['managed-yearly', managedYearly, 12],
      ['managed-monthly', managedMonthly, 1],
    ] as const) {
      const amount = unitPrice(priceId);
      if (amount !== undefined) {
        monthlyPrices.set(key, { amount: amount / months, currency });
      }
    }
    const yearly = unitPrice(managedYearly);
    const monthly = unitPrice(managedMonthly);
    const savedMonths = yearly !== undefined && monthly !== undefined ? monthsFree(yearly, monthly) : 0;
    if (savedMonths > 0) {
      root.querySelector('[data-savings-months]')!.textContent = String(savedMonths);
      root.querySelector<HTMLElement>('[data-savings]')!.hidden = false;
    }
    showPrice();
  })
  .catch(() => console.error('Error fetching Hub prices.'));

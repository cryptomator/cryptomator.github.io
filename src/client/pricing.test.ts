import { describe, expect, it, vi } from 'vitest';

const PricePreview = vi.fn(async () => ({
  data: {
    currencyCode: 'EUR',
    details: {
      lineItems: [
        { price: { id: 'sh_y' }, unitTotals: { subtotal: '9600', total: '11424' } },
        { price: { id: 'sh_m' }, unitTotals: { subtotal: '1000', total: '1190' } },
        { price: { id: 'm_y' }, unitTotals: { subtotal: '14400', total: '17136' } },
        { price: { id: 'm_m' }, unitTotals: { subtotal: '1500', total: '1785' } },
      ],
    },
  },
}));
vi.mock('./paddle', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./paddle')>()),
  loadPaddleBilling: vi.fn(async () => ({ PricePreview })),
}));

describe('pricing', () => {
  it("fills the Standard price for the chosen hosting and billing from Paddle's smallest-unit amounts", async () => {
    document.body.innerHTML = `
      <div data-pricing data-hosting="managed" data-billing="yearly" data-lang="en" data-paddle-token="t" data-paddle-sandbox="true" data-self-hosted-yearly="sh_y" data-self-hosted-monthly="sh_m" data-managed-yearly="m_y" data-managed-monthly="m_m">
        <button data-set-hosting="managed" aria-pressed="true"></button><button data-set-hosting="self-hosted" aria-pressed="false"></button>
        <button data-set-billing="monthly" aria-pressed="false"></button><button data-set-billing="yearly" aria-pressed="true"></button>
        <span hidden data-savings><span data-savings-percent></span></span>
        <span data-price>…</span><p data-price>…</p>
      </div>`;
    await import('./pricing');
    await vi.waitFor(() => expect(document.querySelector('[data-price]')!.textContent).not.toBe('…'));
    expect(PricePreview).toHaveBeenCalledWith({ items: ['sh_y', 'sh_m', 'm_y', 'm_m'].map((priceId) => ({ priceId, quantity: 3 })) });
    expect([...document.querySelectorAll('[data-price]')].map((element) => element.textContent)).toEqual(['€12.00', '€12.00']);
    expect(document.querySelector<HTMLElement>('[data-savings]')!.hidden).toBe(false);
    expect(document.querySelector('[data-savings-percent]')!.textContent).toBe('20');
    document.querySelector<HTMLElement>('[data-set-hosting="self-hosted"]')!.click();
    document.querySelector<HTMLElement>('[data-set-billing="monthly"]')!.click();
    expect(document.querySelector('[data-price]')!.textContent).toBe('€10.00');
    expect(document.querySelector('[data-set-hosting="managed"]')!.getAttribute('aria-pressed')).toBe('false');
  });
});

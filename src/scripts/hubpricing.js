"use strict";

const HUB_MIN_SEATS = 3;

class HubPricing {

  constructor(data) {
    this._data = data;
  }

  loadPrices() {
    $.ajax({
      url: 'https://cdn.paddle.com/paddle/v2/paddle.js',
      cache: true,
      dataType: 'script'
    }).then(() => {
      if (PADDLE_ENABLE_SANDBOX) {
        window.Paddle.Environment.set('sandbox');
      }
      window.Paddle.Initialize({ token: PADDLE_TOKEN });
      // Paddle refuses a quantity below the Hub prices' minimum, so quote that and read the unit totals
      return window.Paddle.PricePreview({
        items: [PADDLE_HUB_SELF_HOSTED_YEARLY_PRICE_ID, PADDLE_HUB_SELF_HOSTED_MONTHLY_PRICE_ID, PADDLE_HUB_MANAGED_YEARLY_PRICE_ID, PADDLE_HUB_MANAGED_MONTHLY_PRICE_ID].map(priceId => ({ priceId: priceId, quantity: HUB_MIN_SEATS }))
      });
    }).then(result => {
      const priceMap = {};
      result.data.details.lineItems.forEach(item => {
        priceMap[item.price.id] = {
          amount: parsePaddleAmount(item.unitTotals.subtotal, result.data.currencyCode),
          currency: result.data.currencyCode
        };
      });

      this._assignPrice(priceMap, PADDLE_HUB_SELF_HOSTED_YEARLY_PRICE_ID, 'selfHostedYearlyPrice', 12);
      this._assignPrice(priceMap, PADDLE_HUB_SELF_HOSTED_MONTHLY_PRICE_ID, 'selfHostedMonthlyPrice', 1);
      this._assignPrice(priceMap, PADDLE_HUB_MANAGED_YEARLY_PRICE_ID, 'managedYearlyPrice', 12);
      this._assignPrice(priceMap, PADDLE_HUB_MANAGED_MONTHLY_PRICE_ID, 'managedMonthlyPrice', 1);

      const mYearly = priceMap[PADDLE_HUB_MANAGED_YEARLY_PRICE_ID];
      const mMonthly = priceMap[PADDLE_HUB_MANAGED_MONTHLY_PRICE_ID];
      if (mYearly && mMonthly) {
        this._data.savingsPercent = Math.max(0, Math.round((1 - mYearly.amount / (mMonthly.amount * 12)) * 100));
      }
    }).catch(() => {
      console.error('Error fetching Hub prices.');
    });
  }

  _assignPrice(priceMap, priceId, dataKey, divisor) {
    const price = priceMap[priceId];
    if (price) {
      this._data[dataKey] = {
        amount: price.amount / divisor,
        currency: price.currency
      };
    }
  }

}

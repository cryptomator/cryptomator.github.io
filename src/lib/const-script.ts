import { createHash } from 'node:crypto';
import { params } from './params';

const string = (value: string | undefined) => `'${(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

// The per-environment constants page scripts read as globals, loaded as a classic script.
export const constScript = [
  '"use strict";',
  '',
  `const API_BASE_URL = ${string(params.apiBaseUrl)};`,
  `const PADDLE_ENABLE_SANDBOX = ${params.paddleEnableSandbox};`,
  `const PADDLE_TOKEN = ${string(params.paddleToken)};`,
  `const PADDLE_VENDOR_ID = ${params.paddleVendorId};`,
  `const PADDLE_DESKTOP_PRICE_IDS = ${JSON.stringify(params.paddleDesktopPriceIds)};`,
  `const PADDLE_ANDROID_PRICE_ID = ${string(params.paddleAndroidPriceId)};`,
  `const PADDLE_HUB_SELF_HOSTED_YEARLY_PLAN_ID = ${params.paddleHubSelfHostedYearlyPlanId};`,
  `const PADDLE_HUB_SELF_HOSTED_MONTHLY_PLAN_ID = ${params.paddleHubSelfHostedMonthlyPlanId};`,
  `const PADDLE_HUB_MANAGED_YEARLY_PLAN_ID = ${params.paddleHubManagedYearlyPlanId};`,
  `const PADDLE_HUB_MANAGED_MONTHLY_PLAN_ID = ${params.paddleHubManagedMonthlyPlanId};`,
  `const PADDLE_PRICES_URL = ${string(params.paddlePricesUrl)};`,
  `const PADDLE_DESKTOP_SALE_PRICE_ID = ${string(params.paddleDesktopSalePriceId)};`,
  `const PADDLE_ANDROID_SALE_PRICE_ID = ${string(params.paddleAndroidSalePriceId)};`,
  `const ESPOCRM_HUB_SELF_HOSTED_PRODUCT_ID = ${string(params.espocrmHubSelfHostedProductId)};`,
  `const ESPOCRM_HUB_MANAGED_PRODUCT_ID = ${string(params.espocrmHubManagedProductId)};`,
  `const HUB_MANAGED_DOMAIN = ${string(params.hubManagedDomain)};`,
  `const STRIPE_PK = ${string(params.stripePk)};`,
  '',
].join('\n');

export const constScriptName = `const.${createHash('sha256').update(constScript).digest('hex')}`;
export const constScriptPath = `/js/${constScriptName}.js`;

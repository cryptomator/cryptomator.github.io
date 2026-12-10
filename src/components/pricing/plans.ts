import type { Lang } from '@/lib/content';
import { t } from '@/lib/i18n';

/** A column of the pricing comparison, as `layouts/partials/pricing/comparison.html` defined `$plans`. */
export interface Plan {
  /** The plan's key in `data/pricing_comparison.yaml`. */
  dataKey: 'Cryptomator' | 'Community' | 'Standard' | 'Enterprise';
  logo: string;
  logoAspect: string;
  brandColor: string;
  brand: string;
  tier?: string;
  priceKey?: string;
  pricePrefixKey?: string;
  pricePeriodKey?: string;
  vatExcluded?: boolean;
  priceDescriptionKey: string;
  href?: string;
  ctaKey?: string;
  event?: string;
}

export function comparisonPlans(lang: Lang): Plan[] {
  const cryptomatorBrand = { logo: '/img/logo.svg', logoAspect: 'aspect-1110/942', brandColor: 'text-primary' };
  const hubBrand = { logo: '/img/zero-knowledge-bot.svg', logoAspect: 'aspect-988/877', brandColor: 'text-hub' };
  return [
    {
      ...cryptomatorBrand,
      dataKey: 'Cryptomator',
      brand: 'Cryptomator',
      priceKey: 'pricing_free',
      priceDescriptionKey: 'pricing_individual_price_description',
      href: '/downloads/',
      ctaKey: 'pricing_individual_cta',
      event: 'pricing-compare-individual-cta',
    },
    {
      ...hubBrand,
      dataKey: 'Community',
      brand: 'Cryptomator Hub',
      tier: t(lang, 'pricing_hub_community_title'),
      priceKey: 'pricing_free',
      priceDescriptionKey: 'pricing_hub_community_price_description',
      href: '/hub/self-hosted/',
      ctaKey: 'pricing_compare_hub_self_hosted_cta',
      event: 'pricing-compare-hub-community-self-hosted-cta',
    },
    {
      ...hubBrand,
      dataKey: 'Standard',
      brand: 'Cryptomator Hub',
      tier: t(lang, 'pricing_hub_standard_title'),
      vatExcluded: true,
      priceDescriptionKey: 'pricing_hub_standard_price_description',
    },
    {
      ...hubBrand,
      dataKey: 'Enterprise',
      brand: 'Cryptomator Hub',
      tier: t(lang, 'pricing_hub_enterprise_title'),
      priceKey: 'pricing_hub_enterprise_price',
      pricePrefixKey: 'pricing_hub_enterprise_price_prefix',
      pricePeriodKey: 'pricing_hub_enterprise_price_period',
      vatExcluded: true,
      priceDescriptionKey: 'pricing_hub_enterprise_price_description',
      href: '/contact-sales/',
      ctaKey: 'pricing_hub_enterprise_cta',
      event: 'pricing-compare-hub-enterprise-cta',
    },
  ];
}

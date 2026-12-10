import { params } from './params';

export interface Banners {
  anniversary: boolean;
  webinar: boolean;
  sale: boolean;
}

function shows(banner: { enabled: boolean; excludePaths: string[] }, path: string): boolean {
  return banner.enabled && !banner.excludePaths.some((excluded) => path.startsWith(excluded));
}

export function activeBanners(path: string): Banners {
  return {
    anniversary: shows(params.anniversaryBanner, path),
    webinar: shows(params.webinar.banner, path),
    sale: shows(params.salePromotion.banner, path),
  };
}

interface PaddingOptions {
  classes: string;
  base: string;
  thinStrip?: string;
  anniversary?: string;
  both?: string;
}

const tokens = (classes: string) => classes.split(' ');
const without = (classes: string, removed: string) =>
  tokens(classes)
    .filter((token) => !tokens(removed).includes(token))
    .join(' ');

/**
 * The attributes that give an element the top padding clearing the fixed nav and the active
 * banners. The webinar strip hides itself client-side; when it is the only strip, the padding
 * assumes the strip, and the site script swaps the expanded tokens for the collapsed ones once
 * the banner reports none. Only the differing tokens are swapped, so a shared token stays.
 */
export function bannerPadding(
  banners: Banners,
  { classes, base, thinStrip = 'pt-28 md:pt-28', anniversary = 'pt-40 md:pt-32', both = 'pt-40 md:pt-40' }: PaddingOptions,
): Record<string, string> {
  const thinStripShown = banners.webinar || banners.sale;
  let padding = base;
  if (thinStripShown && banners.anniversary) {
    padding = both;
  } else if (thinStripShown) {
    padding = thinStrip;
  } else if (banners.anniversary) {
    padding = anniversary;
  }
  const attributes: Record<string, string> = { class: `${classes} ${padding}` };
  if (banners.webinar && !banners.sale) {
    const paddingNoStrip = banners.anniversary ? anniversary : base;
    attributes['data-banner-padding-collapsed'] = without(paddingNoStrip, padding);
    attributes['data-banner-padding-expanded'] = without(padding, paddingNoStrip);
  }
  return attributes;
}

/** A count shortened to thousands or millions (`1.2k`, `3M`), with a decimal comma in German. */
export function formatNumber(num: number, locale: string): string {
  let formatted = String(num);
  if (num >= 1000 && num < 1000000) {
    formatted = (num / 1000).toFixed(1);
    formatted = formatted.endsWith('.0') ? `${formatted.slice(0, -2)}k` : `${formatted}k`;
  } else if (num >= 1000000) {
    formatted = (num / 1000000).toFixed(1);
    formatted = formatted.endsWith('.0') ? `${formatted.slice(0, -2)}M` : `${formatted}M`;
  }
  return locale === 'de' ? formatted.replace('.', ',') : formatted;
}

/** A webinar's start in Berlin time. */
export function formatBerlin(date: Date | string, lang: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(lang || 'en', { timeZone: 'Europe/Berlin', ...options }).format(new Date(date));
}

export function formatWebinarWhen(date: Date, lang: string): string {
  return formatBerlin(date, lang, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
}

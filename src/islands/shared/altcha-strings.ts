export const ALTCHA_KEYS = ['altcha_label', 'altcha_error', 'altcha_expired', 'altcha_verified', 'altcha_verifying', 'altcha_waitAlert'] as const;

export type AltchaMessages = Record<(typeof ALTCHA_KEYS)[number], string>;

/** The site's wording under altcha's own i18n keys, overriding its translation for the page language. */
export function altchaStrings(messages: AltchaMessages): Record<string, string> {
  return {
    label: messages.altcha_label,
    error: messages.altcha_error,
    expired: messages.altcha_expired,
    verified: messages.altcha_verified,
    verifying: messages.altcha_verifying,
    waitAlert: messages.altcha_waitAlert,
  };
}

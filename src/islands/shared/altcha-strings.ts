export const ALTCHA_KEYS = ['altcha_label', 'altcha_error', 'altcha_expired', 'altcha_verified', 'altcha_verifying', 'altcha_waitAlert'] as const;

export type AltchaMessages = Record<(typeof ALTCHA_KEYS)[number], string>;

/** The widget's `strings` attribute: altcha parses it as JSON with its own keys. */
export function altchaStrings(messages: AltchaMessages): string {
  return JSON.stringify({
    label: messages.altcha_label,
    error: messages.altcha_error,
    expired: messages.altcha_expired,
    verified: messages.altcha_verified,
    verifying: messages.altcha_verifying,
    waitAlert: messages.altcha_waitAlert,
  });
}

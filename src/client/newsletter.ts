import { postJson } from './api';

export function subscribeToNewsletter({
  apiBaseUrl,
  email,
  listId,
  captcha,
}: {
  apiBaseUrl: string;
  email: string;
  listId: string | number;
  captcha?: string | null;
}): Promise<unknown> {
  return postJson(`${apiBaseUrl}/connect/newsletter/subscribe`, { email, listIds: [listId], captcha });
}

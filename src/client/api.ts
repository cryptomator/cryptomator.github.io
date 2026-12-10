export type Params = Record<string, string | number | boolean | null | undefined>;

/** A failed request: the HTTP status (0 when the request never got an answer) and the server's `message`, if it sent one. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method: 'GET' | 'POST';
  url: string;
  query?: Params;
  json?: unknown;
  form?: Params;
  headers?: Record<string, string>;
  response?: 'json' | 'text' | 'none';
}

/** URL-encodes the pairs in the form the backends expect: `null` and `undefined` become an empty value. */
function encode(params: Params): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value == null ? '' : String(value))}`)
    .join('&');
}

async function serverMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return typeof body?.message === 'string' ? body.message : '';
  } catch {
    return '';
  }
}

export async function request<T = unknown>({ method, url, query, json, form, headers, response: responseType = 'json' }: RequestOptions): Promise<T> {
  const target = query ? `${url}${url.includes('?') ? '&' : '?'}${encode(query)}` : url;
  const init: RequestInit = { method, headers: { ...headers } };
  if (json !== undefined) {
    init.headers = { 'Content-Type': 'application/json; charset=utf-8', ...headers };
    init.body = JSON.stringify(json);
  } else if (form) {
    init.headers = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', ...headers };
    init.body = encode(form).replace(/%20/g, '+');
  }
  let response: Response;
  try {
    response = await fetch(target, init);
  } catch {
    throw new ApiError(0, '');
  }
  if (!response.ok) {
    throw new ApiError(response.status, await serverMessage(response));
  }
  if (responseType === 'none') {
    return undefined as T;
  }
  return (responseType === 'text' ? await response.text() : await response.json()) as T;
}

export const get = <T = unknown>(url: string, query?: Params, headers?: Record<string, string>) => request<T>({ method: 'GET', url, query, headers });

export const postJson = <T = unknown>(url: string, json: unknown, response: RequestOptions['response'] = 'none') =>
  request<T>({ method: 'POST', url, json, response });

export const postForm = <T = unknown>(url: string, form: Params, { headers, response = 'none' }: Pick<RequestOptions, 'headers' | 'response'> = {}) =>
  request<T>({ method: 'POST', url, form, headers, response });

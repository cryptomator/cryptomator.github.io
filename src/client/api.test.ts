import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, get, postForm, postJson, request } from './api';

function answer(status: number, body: string, contentType = 'application/json') {
  const fetchMock = vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': contentType } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('api', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends a GET query as the backends received it', async () => {
    const fetchMock = answer(200, '{"ok":true}');
    expect(await get('https://api.test/terms', { hub_id: 'a b', session: null, legacy: true })).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/terms?hub_id=a%20b&session=&legacy=true', { method: 'GET', headers: {} });
  });

  it('sends a form body with spaces as plus signs and empty nulls', async () => {
    const fetchMock = answer(200, '');
    await postForm('https://api.test/managed/request', { email: 'a@b.c', phone: null, message: 'hi there' }, { headers: { Authorization: 'Bearer s' } });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/managed/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Authorization: 'Bearer s' },
      body: 'email=a%40b.c&phone=&message=hi+there',
    });
  });

  it('sends a JSON body', async () => {
    const fetchMock = answer(204, '');
    await postJson('https://api.test/session', { hubId: 'h', captcha: undefined });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: '{"hubId":"h"}',
    });
  });

  it("carries the status and the server's message in a failure", async () => {
    answer(409, '{"message":"Duplicate record"}');
    const error = await get('https://api.test/x').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: 'Duplicate record' });
  });

  it('gives an empty message when the failure has no JSON body', async () => {
    answer(500, '<html>oops</html>', 'text/html');
    await expect(get('https://api.test/x')).rejects.toMatchObject({ status: 500, message: '' });
  });

  it('reports a request that got no answer as status 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(get('https://api.test/x')).rejects.toMatchObject({ status: 0 });
  });

  it('reads a text response, and ignores the body when asked to', async () => {
    answer(200, 'eyJ.token', 'text/plain');
    expect(await request({ method: 'GET', url: 'https://api.test/license', response: 'text' })).toBe('eyJ.token');
    answer(200, 'not json', 'text/plain');
    expect(await request({ method: 'POST', url: 'https://api.test/pause', response: 'none' })).toBeUndefined();
  });
});

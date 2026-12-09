import { describe, expect, it } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

const { default: HubRegister } = await import('./HubRegister.vue');

const m = new Proxy({}, { get: (_, key) => String(key) }) as Record<string, string>;

describe('HubRegister', () => {
  it('renders no step on the server, since a confirmation link opens on the last one', async () => {
    const html = await renderToString(createSSRApp(HubRegister, { apiBaseUrl: 'https://api.test', m, altchaStrings: {}, workerUrl: '/worker.js' }));
    expect(html).not.toContain('hub_ce_registration_step_1');
    expect(html).not.toMatch(/<(form|input|button)\b/);
  });
});

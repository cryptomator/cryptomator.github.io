// @ts-check
import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import aliases from './src/integrations/aliases.mjs';
import cspMeta from './src/integrations/csp-meta.mjs';
import hubSession from './src/integrations/hub-session.mjs';
import sitemapCheck from './src/integrations/sitemap-check.mjs';
import sri from './src/integrations/sri.mjs';
import vendorAssets from './src/integrations/vendor-assets.mjs';

// Sources and directives both policies share: the production <meta> (`security.csp`) and the dev/preview header. Kept
// in one place so a host reaches both. connect-src differs on purpose: production gets the build mode's api and Paddle
// API origins from BaseLayout, while the dev header allows every cryptomator.org and Paddle host plus the local apis.
const scriptSources = [
  'https://umami.skymatic.de/',
  'https://community.cryptomator.org/',
  'https://js.stripe.com/',
  'https://*.js.stripe.com/',
  'https://*.paddle.com/',
  'https://www.google.com/',
  'https://www.gstatic.com/',
];
const styleSources = ["'unsafe-inline'", 'https://*.paddle.com/'];
const sharedDirectives = /** @type {const} */ ([
  "img-src 'self' data: https://static.cryptomator.org/ https://*.paddle.com/ https://paddle.s3.amazonaws.com/ https://avatars.githubusercontent.com/",
  "font-src 'self'",
  'media-src https://static.cryptomator.org/',
  'frame-src https://community.cryptomator.org/ https://js.stripe.com/ https://*.js.stripe.com/ https://hooks.stripe.com/ https://*.paddle.com/ https://www.google.com/',
  "base-uri 'self'",
  "form-action 'self' https://www.paypal.com/ https://www.coinpayments.net/",
]);

const contentSecurityPolicy = [
  "default-src 'none'",
  `script-src 'self' 'unsafe-inline' ${scriptSources.join(' ')}`,
  `style-src 'self' ${styleSources.join(' ')}`,
  "connect-src 'self' https://*.cryptomator.org/ https://*.skymatic.de/ https://api.stripe.com/ https://*.paddle.com/ http://localhost/ http://localhost:3300/ http://localhost:8080/",
  ...sharedDirectives,
  "frame-ancestors 'none'",
].join('; ');

export default defineConfig({
  site: 'https://cryptomator.org',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Two routes that produce the same URL fail the build; by default Astro only warns and keeps the higher-priority route.
  prerenderConflictBehavior: 'error',
  // Hugo kept the whitespace between inline elements, which renders as a space; compression drops it.
  compressHTML: false,
  server: {
    port: 1313,
    headers: {
      'Content-Security-Policy': contentSecurityPolicy,
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'X-Content-Type-Options': 'nosniff',
    },
  },
  // The toolbar injects an inline script that the dev Content-Security-Policy blocks.
  devToolbar: { enabled: false },
  // The production script policy: Astro writes it as a <meta> into every page, and the Cloudflare
  // header in front of the site carries no script policy of its own. BaseLayout adds the build
  // mode's api and Paddle API origins to connect-src.
  security: {
    csp: {
      algorithm: 'SHA-384',
      directives: [
        "default-src 'none'",
        "connect-src 'self' https://umami.skymatic.de/ https://api.stripe.com/",
        ...sharedDirectives,
        'upgrade-insecure-requests',
      ],
      scriptDirective: {
        resources: ["'self'", ...scriptSources],
      },
      styleDirective: {
        resources: ["'self'", ...styleSources],
      },
    },
  },
  // sitemapCheck runs before aliases, so a redirect stub cannot stand in for a missing page.
  // cspMeta runs after aliases, so it checks the redirect stubs as well.
  integrations: [
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('altcha-') } } }),
    sitemapCheck(),
    aliases(),
    cspMeta(),
    hubSession(),
    sri(),
    vendorAssets(),
  ],
  // Pages render Markdown with the site's own processor (`src/lib/markdown.ts`). The content layer still
  // compiles every entry into a lazy module nothing renders; without this, Shiki would highlight its code there.
  markdown: { syntaxHighlight: false },
  vite: {
    plugins: [tailwindcss()],
    // Keeps every `?url` asset a file of its own, so each one gets a stable URL and SRI hash.
    build: { assetsInlineLimit: 0 },
  },
});

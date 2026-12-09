// @ts-check
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import aliases from './src/integrations/aliases.mjs';
import blockWhitespace from './src/integrations/block-whitespace.mjs';
import cspMeta from './src/integrations/csp-meta.mjs';
import sitemapCheck from './src/integrations/sitemap-check.mjs';
import sri from './src/integrations/sri.mjs';
import vendorAssets from './src/integrations/vendor-assets.mjs';
import { markdownOptions } from './src/lib/markdown/options.mjs';

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://umami.skymatic.de/ https://community.cryptomator.org/ https://js.stripe.com/ https://*.js.stripe.com/ https://*.paddle.com/ https://www.google.com/ https://www.gstatic.com/",
  "style-src 'self' 'unsafe-inline' https://*.paddle.com/",
  "img-src 'self' data: https://static.cryptomator.org/ https://*.paddle.com/ https://paddle.s3.amazonaws.com/ https://avatars.githubusercontent.com/",
  "connect-src 'self' https://*.cryptomator.org/ https://*.skymatic.de/ https://api.stripe.com/ https://*.paddle.com/ http://localhost/ http://localhost:3300/ http://localhost:8080/",
  "font-src 'self'",
  'media-src https://static.cryptomator.org/',
  'frame-src https://community.cryptomator.org/ https://js.stripe.com/ https://*.js.stripe.com/ https://hooks.stripe.com/ https://*.paddle.com/ https://www.google.com/',
  "base-uri 'self'",
  "form-action 'self' https://www.paypal.com/ https://www.coinpayments.net/",
  "frame-ancestors 'none'",
].join('; ');

export default defineConfig({
  site: 'https://cryptomator.org',
  trailingSlash: 'always',
  build: { format: 'directory' },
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
        "img-src 'self' data: https://static.cryptomator.org/ https://*.paddle.com/ https://paddle.s3.amazonaws.com/ https://avatars.githubusercontent.com/",
        "connect-src 'self' https://umami.skymatic.de/ https://api.stripe.com/",
        "font-src 'self'",
        'media-src https://static.cryptomator.org/',
        'frame-src https://community.cryptomator.org/ https://js.stripe.com/ https://*.js.stripe.com/ https://hooks.stripe.com/ https://*.paddle.com/ https://www.google.com/',
        "base-uri 'self'",
        "form-action 'self' https://www.paypal.com/ https://www.coinpayments.net/",
        'upgrade-insecure-requests',
      ],
      scriptDirective: {
        // Alpine evaluates its attribute expressions with `new Function`.
        resources: ["'self'", "'unsafe-eval'", 'https://umami.skymatic.de/', 'https://community.cryptomator.org/', 'https://js.stripe.com/', 'https://*.js.stripe.com/', 'https://*.paddle.com/', 'https://www.google.com/', 'https://www.gstatic.com/'],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'", 'https://*.paddle.com/'],
      },
    },
  },
  // sitemapCheck runs before aliases, so a redirect stub cannot stand in for a missing page.
  // cspMeta runs after aliases, so it checks the redirect stubs as well.
  integrations: [sitemapCheck(), aliases(), blockWhitespace(), cspMeta(), sri(), vendorAssets()],
  markdown: {
    syntaxHighlight: markdownOptions.syntaxHighlight,
    processor: unified({ smartypants: markdownOptions.smartypants, remarkPlugins: markdownOptions.remarkPlugins, rehypePlugins: markdownOptions.rehypePlugins }),
  },
  vite: {
    plugins: [tailwindcss()],
    // Keeps every `?url` asset a file of its own, so each one gets a stable URL and SRI hash.
    build: { assetsInlineLimit: 0 },
  },
});

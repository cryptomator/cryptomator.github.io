import { cp, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const mathjaxDir = dirname(require.resolve('mathjax/package.json'));
const mathjaxFontDir = dirname(createRequire(join(mathjaxDir, 'package.json')).resolve('@mathjax/mathjax-newcm-font/package.json'));
const publicVendor = new URL('../../public/vendor/', import.meta.url);

/**
 * Copies the files MathJax loads at runtime into public/vendor/: the package's component directories (TeX extensions,
 * assistive MathML) under mathjax/, and the default font's woff2 files and font data under
 * mathjax-fonts/mathjax-newcm-font/. mathjax-config.js points MathJax's loader paths there instead of its CDN. The
 * speech engine (sre/) stays out: its worker starts from a blob: URL, which the CSP blocks.
 */
export default function vendorAssets() {
  return {
    name: 'vendor-assets',
    hooks: {
      'astro:config:setup': async () => {
        await rm(publicVendor, { recursive: true, force: true });
        for (const entry of await readdir(mathjaxDir, { withFileTypes: true })) {
          if (entry.isDirectory() && entry.name !== 'sre') {
            await cp(join(mathjaxDir, entry.name), new URL(`mathjax/${entry.name}/`, publicVendor), { recursive: true });
          }
        }
        await cp(join(mathjaxFontDir, 'chtml'), new URL('mathjax-fonts/mathjax-newcm-font/chtml/', publicVendor), {
          recursive: true,
        });
      },
    },
  };
}

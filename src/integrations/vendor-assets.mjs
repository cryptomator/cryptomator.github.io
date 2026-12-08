import { cp } from 'node:fs/promises';

const mathjaxFonts = new URL('../../node_modules/mathjax/es5/output/chtml/fonts/woff-v2/', import.meta.url);
const publicMathjaxFonts = new URL('../../public/webfonts/mathjax/', import.meta.url);

/** Copies the MathJax web fonts into public/, where MathJax requests them at runtime. */
export default function vendorAssets() {
  return {
    name: 'vendor-assets',
    hooks: {
      'astro:config:setup': async () => {
        await cp(mathjaxFonts, publicMathjaxFonts, { recursive: true });
      },
    },
  };
}

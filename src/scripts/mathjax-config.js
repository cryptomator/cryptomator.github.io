MathJax = {
  loader: {
    // Self-hosted copies (src/integrations/vendor-assets.mjs) of what MathJax loads on demand; the CSP blocks its CDN.
    paths: {
      mathjax: '/vendor/mathjax',
      fonts: '/vendor/mathjax-fonts',
    },
  },
  options: {
    menuOptions: {
      // v3's hidden MathML for screen readers. v4's default speech runs in a blob: worker, which the CSP blocks.
      settings: { enrich: false, assistiveMml: true },
    },
  },
  tex: {
    displayMath: [
      ['\\[', '\\]'],
      ['$$', '$$'],
    ], // block
    inlineMath: [['\\(', '\\)']], // inline
  },
};

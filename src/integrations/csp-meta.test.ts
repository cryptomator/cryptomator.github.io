import { describe, expect, it } from 'vitest';
import { placeCspMeta } from './csp-meta.mjs';

const CSP = `<meta http-equiv="content-security-policy" content="default-src 'none'; script-src 'self'">`;

describe('placeCspMeta', () => {
  it('moves the policy directly after the charset', () => {
    const html = `<html><head><meta charset="utf-8"><link rel="preload" href="/a.woff2"><script src="/a.js"></script>${CSP}</head><body></body></html>`;
    expect(placeCspMeta(html, 'index.html')).toBe(
      `<html><head><meta charset="utf-8">${CSP}<link rel="preload" href="/a.woff2"><script src="/a.js"></script></head><body></body></html>`,
    );
  });

  it('fails a page whose head does not open with the charset', () => {
    const html = `<html><head><!-- <meta charset="latin1"> --><meta charset="utf-8"><script src="/a.js"></script>${CSP}</head><body></body></html>`;
    expect(() => placeCspMeta(html, 'page/index.html')).toThrow(/page\/index\.html/);
  });

  it('fails a page with a head and charset in a comment before the real head', () => {
    const html = `<!-- <html><head><meta charset="latin1"> --><html><head><meta charset="utf-8"><script src="/a.js"></script>${CSP}</head><body></body></html>`;
    expect(() => placeCspMeta(html, 'page/index.html')).toThrow(/page\/index\.html/);
  });

  it('accepts the doctype before the head', () => {
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><script src="/a.js"></script>${CSP}</head><body></body></html>`;
    expect(placeCspMeta(html, 'index.html')).toBe(
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">${CSP}<script src="/a.js"></script></head><body></body></html>`,
    );
  });

  it('fails a page with a script but no policy', () => {
    expect(() => placeCspMeta('<html><head><meta charset="utf-8"></head><body><script src="/a.js"></script></body></html>', 'page/index.html')).toThrow(
      /page\/index\.html/,
    );
  });

  it('passes a redirect stub without a script', () => {
    const stub = '<!doctype html><html lang=en><head><title>/x/</title><meta charset=utf-8><meta http-equiv=refresh content="0; url=/x/"></head></html>';
    expect(placeCspMeta(stub, 'stub/index.html')).toBe(stub);
  });
});

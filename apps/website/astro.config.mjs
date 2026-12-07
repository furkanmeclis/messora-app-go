// Throwaway change: demonstrates the CI changes gate (website only).
import { defineConfig } from 'astro/config';
import { rmSync } from 'node:fs';

// The sitemap (with hreflang pairs), robots.txt, icons and precompression are
// produced by scripts/postbuild.mjs from the built HTML.
export default defineConfig({
  site: 'https://messora.tech',
  trailingSlash: 'never',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  compressHTML: true,
  devToolbar: { enabled: false },
  integrations: [{
    // Strings without a translation are collected in .i18n-missing.jsonl
    // (src/i18n/tx.ts) and fail the build in scripts/postbuild.mjs.
    name: 'messora-i18n-missing',
    hooks: { 'astro:build:start': () => rmSync(new URL('./.i18n-missing.jsonl', import.meta.url), { force: true }) },
  }],
});

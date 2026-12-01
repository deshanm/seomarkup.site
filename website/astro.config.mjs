// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
export default defineConfig({
  site: 'https://www.seomarkup.site',
  // Canonicals and the sitemap use trailing slashes; vercel.json redirects the other form.
  trailingSlash: 'always',
  vite: {
    // src/lib/extension-meta.ts imports ../app/manifest.json (outside this folder) for the version number.
    plugins: [tailwindcss()],
  },
  integrations: [
    mdx(),
    preact(),
  ],
});

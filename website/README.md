# SEOMarkup Website

The marketing site and free tools at [seomarkup.site](https://www.seomarkup.site). Built with [Astro](https://astro.build), Tailwind CSS v4, Preact islands and MDX.

## Local development

```bash
npm install
npm run dev      # http://localhost:4321
npm run check    # astro check (types)
npm run build    # production build → dist/
npm run preview  # preview the production build locally
```

From the repo root, `node scripts/check-site-jsonld.js website/dist` checks every JSON-LD block in the build with the extension's rules (CI runs it, plus a link checker).

## Adding an article

1. Create `src/pages/your-slug.mdx` with frontmatter:
   ```mdx
   ---
   title: "Your Page Title"
   description: "One-sentence description for meta/OG."
   publishedAt: 2026-01-15
   updatedAt: 2026-01-15
   author: "Deshan M"
   layout: '../layouts/ArticleLayout.astro'
   ---
   ```
2. Add an entry to `src/lib/articles.ts`. It feeds the resources index, the sitemap (`lastmod` from frontmatter) and the "Read next" links.
3. `ArticleLayout` adds `Article` and `BreadcrumbList` JSON-LD and the "Updated" date.

Facts about Google's rich results change often: link the Google Search Central page you relied on, and update `updatedAt` when you revise.

## Adding a schema generator type

1. Add the type to `src/lib/schema-validation.ts` (fields marked required or recommended exactly as Google's docs say, with the docs URL in a comment).
2. The generator (`src/components/tools/SchemaGenerator.tsx`) picks it up from that map.
3. If the extension should check the type too, add it to `app/rules.js` with a test in `tests/rules.test.js`.

## Project structure

```
website/
├── public/           static assets (favicons, robots.txt, OG image, demo video)
├── vercel.json       trailing slashes, redirects, security headers
└── src/
    ├── layouts/      BaseLayout, ArticleLayout, ToolLayout
    ├── components/   tool islands (generator, rich result preview, SERP preview)
    ├── pages/        routes: index, articles (*.mdx), tools, resources, changelog, compare, privacy, terms, sitemap.xml
    ├── lib/          extension-meta (version, store/GitHub URLs, store stats), articles, schema validation
    └── styles/       global CSS (Poppins is self-hosted via @fontsource)
```

`src/lib/extension-meta.ts` imports `app/manifest.json` for the version; the changelog page imports `CHANGELOG` from `app/constants.js`. Store numbers in `STORE_STATS` are updated by hand.

## Deployment

Static site built with `astro build`. Deploys automatically from `main` via Vercel (project root `website/`); PRs get preview deployments.

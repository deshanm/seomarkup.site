# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo structure

Two independent subprojects share this root:

- **`app/`** — Chrome extension (MV3, vanilla JS, no build step)
- **`website/`** — Astro 6 marketing site + free tools (Tailwind CSS v4, Preact islands, MDX)

They are linked by plain imports: `website/src/lib/extension-meta.ts` imports `app/manifest.json` (version), the changelog page imports `CHANGELOG` from `app/constants.js`, and `scripts/check-site-jsonld.js` runs `app/rules.js` over the built site.

## Commands

### Chrome extension (`app/`)

No build step. Load unpacked from `app/` in `chrome://extensions` with Developer mode enabled. Tooling lives at the repo root so nothing extra ships in the extension:

```bash
npm install
npm test        # node:test over tests/ (rules, helpers, extract + tree against jsdom)
npm run lint    # ESLint for app/, tests/, scripts/
npm run zip     # dist/seomarkup-<version>.zip
```

When the extension changes, bump `version` in `app/manifest.json` and add the matching first entry to `CHANGELOG` in `app/constants.js` (a test enforces it; the website's /changelog reads it too, and the site shows the manifest version as current, so upload to the Web Store soon after merging).

### Website (`website/`)

```bash
cd website
npm install
npm run dev      # http://localhost:4321
npm run check    # astro check
npm run build    # production build → dist/
npm run preview  # preview production build
```

CI (`.github/workflows/ci.yml`) runs the extension tests and lint, the website check and build, the site JSON-LD check, and a link checker.

## Architecture: website

**Rendering:** Astro static output. Pages are `.astro` or `.mdx`; interactive tools are Preact islands (`client:load`).

**Layouts:**
- `BaseLayout.astro` — wraps every page with the yellow-header nav, footer, and global SEO tags
- `ArticleLayout.astro` — extends BaseLayout; injects `Article` + `BreadcrumbList` JSON-LD, the Updated date and "Read next" links for MDX articles
- `ToolLayout.astro` — extends BaseLayout with tool-page chrome

**Tools (Preact islands):**
- `SchemaGenerator.tsx` — reads field definitions from `src/lib/schema-validation.ts` and emits JSON-LD; adding a new schema type means adding it to that file only
- `RichResultPreview.tsx` / `SerpPreview.tsx` — client-side Google SERP preview

**Content:**
- Articles live as MDX files directly in `src/pages/<slug>.mdx` (not in a content collection). Frontmatter fields: `title`, `description`, `publishedAt`, `updatedAt`, `author`, `layout`.
- Each article also needs an entry in `src/lib/articles.ts` (resources index, sitemap, related links).
- Google's rich-result rules change often (FAQ restricted and HowTo removed in 2023, sitelinks search box retired 2024, several types phased out 2025). Don't describe a feature as current without checking Google Search Central.

## Architecture: extension (`app/`)

Entry point is `popup.html` → `popup.js`. `extractPage()` in `extract.js` is injected into the active tab via `chrome.scripting.executeScript` when the popup opens (it must stay self-contained: no imports). There is no background script.

Key files: `popup.js` (orchestration and UI), `extract.js` (JSON-LD, Microdata, RDFa), `rules.js` (Google rich-result checks, pure), `tree.js` (JSON tree; builds DOM with `textContent` only, never `innerHTML` with page data), `utils.js` (popup helpers), `constants.js` (icons, URLs, changelog).

## Extension UI principles

The owner wants the popup simple and easy: no dark theme, no settings, no extra panels or toolbars. Each card shows the type, a plain status (Looks good / N tips / N to fix), the issues and the data. Prefer removing a feature over adding a control.

## Design system (website)

There is no separate design doc; these rules are the spec. Respect them when touching website UI:

- **Palette:** black (#000), white, and yellow (#facc15) only. No other hues.
- **Yellow is a signal, not a paint color** — used only on active CTAs, eyebrow labels, and earned states. Rare on white sections; more present on dark ones.
- **Font:** Poppins everywhere. Hierarchy is expressed through weight (400 vs 700), not through adding size steps.
- **The cat mascot appears exactly once per page** — never scaled to icon size, never repeated.
- **No gradient text, no glassmorphism, no hero-stat grids, no left-stripe card borders, no nested cards.**
- **Sections alternate tonal planes** (white → yellow-wash → near-black → white) rather than using shadows for depth.
- The yellow header (`#fde68a`) is a brand signature — do not normalize it to white.

## Backlog

All known bugs and improvement ideas live in `docs/IMPROVEMENTS.md` (priority + size per item). Tick items off there when a PR lands.

## Deployment

The website deploys automatically from `main` via Vercel static adapter. PRs get preview deployments. Do not push directly to `main`.

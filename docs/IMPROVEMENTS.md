# Improvements backlog

Every suggestion from the review on 2026-12-01: the extension (`app/`), the website (`website/`), and the repo around them. Bugs, wrong claims, small polish, and larger product ideas are all here.

How to read an item:

- **Priority:** **P0** fix soon (broken, unsafe, or untrue), **P1** worth doing next, **P2** idea or polish.
- **Size:** **S** under an hour, **M** about a day, **L** several days or a design decision.
- **Paths:** where the evidence is.
- **(verify):** the claim comes from memory of Google's changelog, not from a check. Confirm it against the current Google docs first.

Tick items off as they land and note the PR, e.g. `- [x] ... (#12)`. Open items carry an italic note when they were partly done or skipped on purpose. The popup is meant to stay simple (no dark theme, no extra panels), so weigh new extension features against that.

---

## 1. Extension: bugs and correctness

- [x] **P0 · S** **Page JSON-LD is rendered as HTML in the popup.** The vendored jsonTree builds `innerHTML` from labels and values with no escaping, so any site can inject markup (links, forms, layout) into the popup. CSP blocks scripts, but nothing else. It also displays harmless `<b>` in a description wrongly. Escape the text, or build the nodes with `textContent`. (`app/libs/jsonTree/jsonTree.js:227,247,397,474`) (#23)
- [x] **P0 · S** **`@graph` items lose `@context`.** Flattening pushes the bare graph items, so "Copy JSON" and "Copy as `<script>` tag" on them produce JSON-LD Google can't read. Carry the parent `@context` onto each item, at least when copying. (`app/utils.js:56-57`) (#23)
- [x] **P1 · S** **Invalid JSON is silently "repaired".** When parsing fails, numbers such as a GTIN with a leading zero get quoted and the parse retries, so a page Google can't read shows as fine. Report it as an error, and add "the extension repaired it to show you" as a note. (`app/utils.js:21-41`) (#23)
- [x] **P1 · S** **"No schema" takes about 5 seconds.** It retries 5 times, 1 s apart, before showing the empty state, even when Microdata was found. Show the result at once and retry once in the background, or watch for new `ld+json` scripts with a short `MutationObserver`. (`app/popup.js:89-133`) (#23)
- [x] **P1 · S** **The copied `<script>` tag isn't escaped.** A value containing `</script>` or `<!--` breaks the tag on the user's page. Use `JSON.stringify(...).replace(/</g, '\\u003c')`. (`app/popup.js:413`) (#23)
- [x] **P1 · S** **Schema.org docs links break for some `@type` values.** A full URL `@type` (`https://schema.org/Product`), a prefixed one (`schema:Product`) or an array gets no link or a broken one. Normalise the type, and give each type in an array its own link. (`app/popup.js:348-386,436`) (#23)
- [x] **P1 · S** **Nested arrays and graphs aren't flattened.** Only the top-level `@graph` and plain arrays are; an array of objects that each carry `@graph` isn't. Flatten recursively. (`app/utils.js:55-62`) (#23)
- [x] **P2 · S** **Microdata and RDFa counts run high.** They include nested items, so count only top-level ones. The RDFa selector `[typeof][vocab], [typeof]` is the same as `[typeof]`. (`app/utils.js:65-68`) (#23)
- [x] **P2 · S** **Error banner numbering.** "Block N" counts the failed blocks, not the script's position on the page. Show the script's real position (and maybe its first characters) so users can find it. (`app/utils.js:46-53`, `app/popup.js:312-316`) (#23)
- [ ] **P2 · S** **Empty `ld+json` scripts are skipped silently.** Report them as a warning. (`app/utils.js:48`) _Removed in #23 to keep the popup simple (an empty script does nothing)._
- [x] **P2 · S** **Search is slow and resets the view.** It rebuilds every tree on each keystroke, and clearing it collapses accordions the user had opened. Search the existing DOM, and restore the open/closed state on clear. (`app/popup.js:492-527`) (#23)
- [x] **P2 · S** **Restricted pages give a raw error.** Chrome Web Store, `file://` and PDF pages show the raw `chrome.runtime.lastError` text. Map the common errors to plain words. (`app/popup.js:108-111`) (#23)
- [ ] **P2 · S** **Frames are ignored.** JSON-LD inside iframes isn't read. Decide whether that's wanted; if so, use `allFrames: true` and group results by frame. (`app/popup.js:102-106`) _Not done: cross-origin frames need host permissions; decide first._

## 2. Extension: copy and wording

- [x] **P0 · S** **The empty state says missing schema leads to "lower search rankings".** Google says structured data is not a ranking factor. Say it makes pages eligible for rich results and easier for search engines and AI to understand. (`app/popup.html:47-53`) (#23)
- [x] **P1 · S** **Empty state grammar.** Change "Not Found any Schema" to "No structured data found on this page". Also fix the double full stop "visitors..". (`app/popup.html:42,53`) (#23)
- [x] **P1 · S** **The empty state's "Try it out" tells users to visit seomarkup.site**, which reads like an ad. Lead with something useful instead: "Check the page source", "This page has N Microdata items", "Generate markup for this page" (link to the generator). (`app/popup.html:55-60`) (#23)
- [x] **P1 · S** **UTMs are misspelled and misplaced.** `utm_source=extention` is misspelled. On the feedback links the UTMs sit after the `#` (`#feedback-open?utm_...`), where GA4 can't see them. Use `?utm_source=extension&utm_medium=...#feedback-open`, and check that `BaseLayout.astro:230` still opens the modal. (`app/popup.html:16,58,73,77`) (#23)
- [x] **P1 · S** **Pick one name.** It appears as "SEOMarkup Structured Data Schema Inspector", "SEOmarkup Inspector", "SEO Markup Viewer" (popup title) and "SEOMarkup Inspector" (rating banner); the Web Store slugs differ too. Use one name in the manifest, the popup, the store listing and the site. (`app/manifest.json:3-4`, `app/popup.html:7`, `app/popup.js:212`, `app/constants.js:33-36`) (#23)
- [x] **P2 · S** **Header `aria-label` is wrong.** It calls the header link the "Chrome Web Store page", but the link goes to seomarkup.site. (`app/popup.html:14`) (#23)
- [x] **P2 · S** **Remove the commented-out "Custom SEO Markup Audit" link**, or decide to build it. (`app/popup.html:63`) (#23)
- [x] **P2 · S** **The changelog lists only 1.0.8.** Keep it in step with the manifest version, and add a full changelog page on the website. (#23)

## 3. Extension: features

### Validation (the biggest gap)
- [x] **P1 · L** **Check each schema against Google's rich-result rules.** Show required properties missing (error), recommended missing (warning), and an "eligible for: Product snippet / Review stars / …" badge. Today the popup only displays JSON; this would make it a real tool. Share the rules with the website (see section 7). (#23)
- [x] **P1 · M** **Flag types Google no longer shows** (FAQ outside gov/health, HowTo, sitelinks search box) as "valid schema, no rich result", so users don't chase dead features. (#23)
- [x] **P2 · M** **Check values, not just presence:** ISO 8601 dates, ISO 4217 currency, `price` as a number, absolute URLs for `url`/`image`, `priceValidUntil` in the past, an image URL that 404s (needs fetch permission, optional). _Done except checking that image URLs load (needs fetch permission)._
- [ ] **P2 · M** **Detect duplicates and conflicts:** two `Product` blocks, an Organization repeated with different names, `@id` references with no match. _Built, then removed in #23 to keep the popup simple._

### Seeing more of the page
- [x] **P1 · M** **Show Microdata and RDFa**, converted to the same tree, instead of only counting them. (#23)
- [ ] **P2 · M** **Raw HTML vs rendered page.** Fetch `location.href` from the content script and compare its JSON-LD with the live DOM's. Mark each block "in source" or "added by JavaScript" (GTM and client-side injected markup are a common source of Google surprises). _Built, then removed in #23 to keep the popup simple._
- [ ] **P2 · M** **Resolve `@id` references.** Make an `@id` reference clickable so it jumps to its node, or show a small graph view of how the entities connect. _Built, then removed in #23 to keep the popup simple._
- [ ] **P2 · M** **Rich result preview in the popup.** For Product, Recipe, Article, Event and so on, show the summary card Google would draw (name, price, rating, image) above the raw tree. _Partly: each card shows a one-line summary (name · price · rating); no visual card yet._
- [ ] **P2 · M** **Page SEO basics tab:** title, meta description with lengths, canonical, robots, hreflang, Open Graph and Twitter tags. Common in competing extensions; keep it optional so the popup stays focused. _Built, then removed in #23 to keep the popup simple._
- [ ] **P2 · S** **Show where each block came from**: script index, inline vs injected, and the first characters of the tag. _Removed in #23 to keep the popup simple; errors still name the script number._

### Workflow
- [x] **P1 · S** **Open the first accordion by default** when there's only one schema (or always the first), so users see data without a click. (#23)
- [ ] **P2 · S** **Expand all / collapse all**, plus **Copy all** and **Download all** (one file with every block). _Built, then removed in #23 to keep the popup simple._
- [ ] **P2 · M** **"Open in the website's Rich Result Preview"**, with the JSON passed in the URL hash (compressed). This links the extension to the website's tools. _Not done: the preview page would need to read the hash._
- [ ] **P2 · M** **"Edit and re-test":** open a block in an editor (popup or website), change it, re-validate, then copy. _Not done._
- [ ] **P2 · M** **Side panel mode** (`chrome.sidePanel`), so the inspector stays open while the user clicks through pages. _Not done._
- [ ] **P2 · M** **Toolbar badge** showing the schema count per tab. It needs a content script on every page and broader host permissions, which hurts the "minimal permissions" selling point; decide before building. _Not done: needs broader permissions; decide first._
- [x] **P2 · S** **Keyboard shortcut** to open the popup (`commands` in the manifest). (#23)
- [ ] **P2 · S** **Filter by type** (chips for Product, BreadcrumbList, …), and a choice to search keys, values or both. _Built, then removed in #23 to keep the popup simple._
- [ ] **P2 · S** **Dark mode** following `prefers-color-scheme`. _Built, then removed in #23: the owner doesn't want a dark theme._
- [x] **P2 · S** **Store prompt state in `chrome.storage.local`** (or `.sync`, which follows the user across devices) instead of `localStorage`. (`app/popup.js:33-49`) (#23)
- [ ] **P2 · M** **Firefox and Edge builds.** MV3 is mostly compatible; Edge is a straight re-publish. _Not done._
- [ ] **P2 · M** **Localisation** with `_locales` (German, Spanish, Portuguese, Japanese are big SEO markets). _Not done._

## 4. Extension: engineering

- [x] **P1 · M** **Replace the vendored jsonTree** (860 lines, 2017) with a small renderer of your own that escapes by default and supports search highlight, `@id` links and per-node copy. That fixes the injection bug for good. (`app/libs/jsonTree/`) (#23)
- [x] **P1 · M** **Automated tests.** (#23)
  - Unit tests for `getSchemaJson`: `@graph`, arrays, broken JSON, leading-zero GTIN, empty scripts.
  - A Playwright run that loads the unpacked extension against fixture pages, replacing the manual checklist in `app/README.md`.
- [ ] **P2 · S** **Add ESLint and Prettier**, and run them in CI. _Partly: ESLint runs in CI (`npm run lint`); no Prettier._
- [ ] **P2 · M** **Release pipeline.** A GitHub Action that checks the manifest version was bumped, zips `app/`, and uploads to the Chrome Web Store (e.g. `chrome-webstore-upload-cli`). _Partly: CI builds the zip as an artifact and `npm run zip` exists; upload to the store is still manual (needs store API secrets)._
- [x] **P2 · S** **Split `utils.js`.** `getSchemaJson` runs in the page while the rest runs in the popup, so put it in its own file to make that boundary obvious. (#23)
- [x] **P2 · S** **Clean up the icons.** `arrow-down-tray.svg` and `document-duplicate.svg` in `app/icons/` look unused now that the SVGs are inline in `constants.js`; remove whichever is dead. (#23)

## 5. Website: wrong or broken (P0)

- [x] **P0 · S** **The GitHub links are broken.** (#23)
  - Header, mobile menu and footer link to `https://github.com/d%%$/schema-markup` (HTTP 400). (`website/src/layouts/BaseLayout.astro:154,190,213`)
  - Other pages link to `deshanm/schema-markup` (404). (`website/src/pages/terms.mdx:16`, `schema-cheat-sheet.mdx:254`)
  - The root README's clone URL is also wrong. (`README.md`)
  - Fix: add one `GITHUB_URL` constant in `src/lib/extension-meta.ts`, pointing at the public `deshanm/seomarkup.site` repo.
- [x] **P0 · S** **The generator's copied `<script>` tag isn't escaped.** A value containing `</script>` or `<!--` breaks the user's page. (`website/src/components/tools/SchemaGenerator.tsx:290`) (#23)
- [x] **P0 · M** **FAQ and HowTo are still sold as rich results.** Since 2023 Google shows FAQ results only for well-known government and health sites, and removed HowTo results entirely. Label both "restricted" or "removed", keep the markup for its meaning, and stop leading the generator with FAQ. (`SchemaGenerator.tsx:28-30,111`, FaqMock in `RichResultPreview.tsx`, `schema-cheat-sheet.mdx:125,192,495,504`, `how-google-uses-structured-data.mdx:48`, home FAQ in `index.astro`) (#23)
- [x] **P0 · S** **The sitelinks search box is described as current.** Google retired it in November 2024; remove those sections. (`how-google-uses-structured-data.mdx:53-54`, `schema-cheat-sheet.mdx:410`) (#23)
- [x] **P0 · S** **LocalBusiness star ratings are promised.** Self-serving reviews on LocalBusiness and Organization haven't been eligible for stars since 2019. Remove the rating fields there or add a warning. (`SchemaGenerator.tsx:114`) (#23)
- [x] **P0 · S** **The `priceValidUntil` explanation is backwards.** Leaving it out is fine; only a date in the past hurts. Also, every example uses `2026-12-31`, which expires this month: derive the example date as today plus one year. (`schema-validation.ts:50`, `ecommerce-structured-data.mdx:110,134-135`, `SchemaGenerator.tsx:57`, `RichResultPreview.tsx:22`) (#23)
- [x] **P0 · S** **Article "required" fields are wrong.** Google lists no required Article properties. Make `publisher`, the logo, `headline`, `image`, the dates and `author` recommended, and drop the 110-character headline rule. (`schema-validation.ts:82-89`, `SerpPreview.tsx:228-231`, `schema-cheat-sheet.mdx:89`) (#23)
- [x] **P0 · S** **Step 3 tells users to click "Check for Errors"**, but no such button exists; validation runs live. Reword the step. (`website/src/pages/schema-generator.astro:26`) (#23)
- [x] **P0 · S** **The cheat sheet invents facts about the brand.** It gives SEOMarkup a made-up "4.8 / 42" rating and invents "SEOMarkup Academy". Use clearly fictional names ("Example Co."). (`schema-cheat-sheet.mdx:423ff`) (#23)

## 6. Website: tool logic (P1)

- [x] **P1 · S** **Rating check is too strict.** It requires `reviewCount`, but Google also accepts `ratingCount`. (`SerpPreview.tsx:213`) (#23)
- [x] **P1 · S** **`offers` is assumed to be a single Offer.** Arrays and `AggregateOffer` (`lowPrice`) are reported as "missing price". (`SerpPreview.tsx:33,205`) (#23)
- [x] **P1 · S** **Product `image` is called required.** It isn't; Google needs `name` plus one of `offers`, `review` or `aggregateRating`. Recipe `author` is called required too; it is recommended. (`SerpPreview.tsx:209,248`) (#23)
- [x] **P1 · S** **LocalBusiness subtypes get "No preview".** Restaurant, Store and the rest should be handled like LocalBusiness. Map subtypes to their parent. (`SerpPreview.tsx`) (#23)
- [x] **P1 · S** **Dates show a day early in the Americas.** `new Date('2026-05-01')` is read as UTC. Parse date-only strings as local time. (`SerpPreview.tsx:112,184`) (#23)
- [x] **P1 · S** **The preview rejects a pasted `<script>` tag.** It gives a parse error on exactly what the generator copies; strip the wrapper before parsing. Input `[null]` crashes the island. (`RichResultPreview.tsx:160,180`) (#23)
- [x] **P1 · S** **The generator emits empty strings.** Blank address fields come out as `"addressRegion": ""`; drop empty fields. The FAQ pair check covers only q2, so q3 with no answer is dropped silently. Price and rating are never checked as numbers. (`schema-validation.ts:175-179,258`) (#23)
- [x] **P1 · M** **No title or description length rules.** The SERP preview renders any length. Add pixel-width truncation (about 600 px for titles, about 920 px for descriptions on desktop) using canvas `measureText`. (`SerpPreview.tsx`) (#23)

## 7. Website: SEO, markup and infrastructure

- [x] **P1 · S** **Fix the site's own JSON-LD.** An SEO brand needs flawless markup. (#23)
  - The article BreadcrumbList skips the visible "Resources" level. (`ArticleLayout.astro:49-56`)
  - The Article schema has no `image`.
  - Privacy and Terms are emitted as `Article`, and render two H1s (the layout's title plus `#` in the MDX).
  - The home FAQPage schema has 5 questions with different wording from the 6 visible ones; it must match.
  - SoftwareApplication has no `aggregateRating`. Add the real Web Store rating if allowed; it currently isn't eligible for the software rich result.
  - SoftwareApplication's `datePublished: "2024-01-01"` looks like a placeholder; use the real date.
  - The 404 page has a canonical (`/404/`); remove it and add `noindex`.
- [ ] **P1 · S** **Duplicate URLs and a temporary redirect.** _Partly: trailing slashes fixed (`trailingSlash: 'always'`, `website/vercel.json`); the apex 307→308 is a Vercel Domains setting for the owner._
  - `/x` and `/x/` both return 200, and so does `/index.html`.
  - The bare domain redirects to www with a temporary 307.
  - Fix: set `trailingSlash` in `astro.config.mjs` and make the redirect permanent (308) on Vercel.
- [x] **P1 · S** **Images are too heavy.** (#23)
  - `app-recording.gif` is 2.5 MB: convert it to MP4/WebM (about 200 KB) with a poster image.
  - `logo.png` is 535 px and 130 KB but shows at 32–72 px.
  - `step-3.png` is 990 px but shown 200 px tall.
  - No image has `width`/`height`, which causes layout shift. Use `astro:assets` `<Image>`. (`website/public/`)
- [ ] **P1 · M** **Share validation rules between the app and the website.** Move them into one ESM file that both import; the website already imports `app/manifest.json`. That makes the in-popup validation (section 3) and the site's tools agree. _Partly: `scripts/check-site-jsonld.js` runs `app/rules.js` over the built site; the website's tools still use `schema-validation.ts`._
- [x] **P2 · S** **Self-host Poppins** (three weights, woff2) instead of Google Fonts with the print/onload trick. (#23)
- [x] **P2 · S** **Delete the legacy `website/index.html`** (Tailwind 2 CDN, 47 KB, unused). (#23)
- [x] **P2 · S** **Drop `preact({ compat: true })`.** It ships the signals module, which isn't used (about 3 KB gzip per tool page). (`astro.config.mjs`) (#23)
- [ ] **P2 · M** **Move the articles into an Astro content collection** with checked frontmatter. Generate the sitemap (with `lastmod`) and the resources list from it, instead of maintaining both by hand. Remove the unused `@astrojs/sitemap` dependency, or use it. (`src/pages/sitemap.xml.ts`, `src/pages/resources/index.astro`) _Partly: `src/lib/articles.ts` now feeds the sitemap (with lastmod), resources list and related links; not a content collection._
- [x] **P2 · S** **Show "Updated on" dates** on articles; `updatedAt` exists in frontmatter. (#23)
- [ ] **P2 · M** **Per-page Open Graph images** (generated at build time) instead of one shared `og-image.png`. _Not done._
- [x] **P2 · S** **Security headers** in `vercel.json`: CSP, `Referrer-Policy`, `X-Content-Type-Options`, `frame-ancestors`, and a long cache on hashed assets. _Done without a CSP, so GA4 and Tally keep working._

## 8. Website: content accuracy

- [x] **P1 · S** **Fix wrong statements in `how-google-uses-structured-data.mdx`.** (#23)
  - It says schema.org flags "missing required fields"; schema.org has no required fields, only Google does. (line 98)
  - The John Mueller quote links an unrelated page-experience post. (line 64)
  - "Structured data signals are one of many…" probably isn't on the cited page. (line 43, verify)
  - "Days between crawl and render" is outdated; Google cites a median of seconds.
- [x] **P1 · S** **Review the LLM article** for dated claims: that ChatGPT uses Bing, that Bing feeds Perplexity's index, and that the labs don't support `llms.txt`. Date-stamp anything that changes fast. (`llms-and-structured-data.mdx`, verify) (#23)
- [x] **P1 · S** **Course info and Book results** are probably among those Google dropped in 2025; check and update the cheat sheet. (`schema-cheat-sheet.mdx`, verify) (#23)
- [ ] **P2 · M** **Keep a page of rich results Google shows today**, with dates, kept current. It's useful, linkable, and a reason to come back. _Not done._
- [ ] **P2 · L** **Write one guide per type** (Product, Article, Recipe, Event, LocalBusiness, Organization, BreadcrumbList, VideoObject, JobPosting): required/recommended table, copy-paste example, common errors, and a link to the generator prefilled. Good long-tail search traffic. _Not done._
- [ ] **P2 · S** **Author page and bio** (experience signals); link the articles' `author` to it in markup. _Not done._
- [x] **P2 · S** **Link related articles and tools to each other** more (each article ends with related articles and the matching tool). (#23)

## 9. Website: product, conversion and trust

- [x] **P1 · S** **Update the stats.** The Web Store shows about 4,000 users and 5.0 from 10 ratings; the site says "3,000+" with no rating. Show the real numbers, ideally read from one constant. (#23)
- [x] **P1 · S** **Use one Chrome Web Store link everywhere** (`CHROME_STORE_URL`); ArticleLayout and the rich-result CTAs hardcode their own. Add UTMs and a GA4 outbound-click event, so installs can be traced to pages. (#23)
- [ ] **P1 · S** **Analytics consent.** GA4 runs with no consent banner, which matters for EU visitors (verify). Either add consent, or move to cookieless analytics (Vercel Analytics, Plausible) and drop the banner question entirely. _Not done: owner decision (consent banner vs cookieless analytics)._
- [x] **P2 · M** **Honest comparison page:** SEOMarkup vs Google Rich Results Test, the Schema.org validator, Chrome DevTools, and other inspector extensions. Say what each does best; it builds trust and ranks for "alternative" searches. (#23)
- [ ] **P2 · M** **More generator types:** Organization, BreadcrumbList, Event, Recipe, VideoObject, JobPosting, SoftwareApplication. Lead with the types that still earn rich results, not FAQ. _Partly: Event, Organization and BreadcrumbList added, Product leads; Recipe, VideoObject, JobPosting, SoftwareApplication still to do._
- [ ] **P2 · L** **A "test a URL" tool on the site.** A Vercel function fetches the page, extracts JSON-LD, Microdata and RDFa, and runs the shared rules. It needs rate limiting and SSRF protection (block private IPs). _Not done._
- [ ] **P2 · M** **Smaller tools:** a Microdata → JSON-LD converter, and a JSON-LD diff (before/after). _Not done._
- [x] **P2 · S** **Changelog page** for the extension, which the popup's "What's new" banner can link to. (#23)
- [ ] **P2 · S** **Put the real store rating, users and an open-source badge near every install button.** _Partly: shown under the hero's install button from one `STORE_STATS` constant; not beside every button._

## 10. Website: accessibility and design

- [x] **P1 · S** **Form labels aren't tied to inputs** (`for`/`id`) in the generator and preview. (`SchemaGenerator.tsx:177`, `RichResultPreview.tsx:207`) (#23)
- [x] **P1 · S** **Tabs have no ARIA roles** (`tablist`, `tab`, `tabpanel`) and no arrow-key navigation. (#23)
- [x] **P1 · S** **The Resources menu opens on hover only.** Open it on `:focus-within` and on click for touch. (`BaseLayout.astro:114`) (#23)
- [x] **P1 · S** **Contrast.** `text-yellow-600` at 11 px on white (about 2.9:1) fails WCAG AA. Use black text on a yellow pill, or a darker tone. (`SchemaGenerator.tsx:366`, step numbers in `index.astro:315`) (#23)
- [x] **P2 · S** **The design doc is missing or contradicted.** (#23)
  - `CLAUDE.md` refers to a `DESIGN.md` that isn't in the repo; write it, or fold the rules into `CLAUDE.md`.
  - The header is white with a blur (`BaseLayout.astro:95`), against the stated "yellow `#fde68a` header, no glassmorphism" rule.
  - The cat appears three times on `/`, against "once per page".
  - Either fix the site or update the rules.

## 11. Repo and process

- [x] **P1 · S** **Fix the stale docs.** (#23)
  - `CLAUDE.md`: articles live in `src/pages/*.mdx`, not `resources/`; ArticleLayout doesn't inject FAQPage; `DESIGN.md` is missing.
  - `website/README.md`: mentions `npm test` and `__tests__` (neither exists) and `@astrojs/sitemap` auto-pickup (not used).
- [x] **P1 · S** **Add CI** (GitHub Actions) on pull requests: (#23)
  - Website build, plus `astro check` (install `@astrojs/check`).
  - A link checker; it would have caught the broken GitHub links.
  - A JSON-LD check of the built pages, so the site tests its own markup.
- [ ] **P2 · S** **Dependabot has 13 open branches.** Group updates (one weekly PR for `website/`) and auto-merge patch updates once CI exists. _Partly: `.github/dependabot.yml` now groups updates; the 13 existing branches still need closing or merging._
- [x] **P2 · S** **Add issue and PR templates** ("bug on page URL…", "schema type request"). (#23)
- [ ] **P2 · S** **Fill in the goals in `~/personal/CLAUDE.md`** (portfolio, users, revenue?). Which section-3 features matter depends on them. _Not done: owner decision._

---

## Suggested order

1. **Safety and honesty:** popup HTML injection, GitHub links, both `<script>` escapes, the "rankings" claim, outdated FAQ/HowTo/sitelinks/LocalBusiness claims, the made-up rating.
2. **Correctness:** `@context` on `@graph` items, no silent repair, no 5 s wait, fixes to the website tool logic, the site's own JSON-LD.
3. **Foundations:** shared rules file, own tree renderer, tests and CI, image weight, URL hygiene.
4. **Differentiators:** in-popup validation, Microdata/RDFa display, source vs rendered, links between the extension and the site, per-type guides.

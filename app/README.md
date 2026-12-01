# SEOMarkup: structured data inspector (Chrome extension)

Shows the structured data on the active tab and checks it against Google's rich result requirements.

## Features

- Reads every `<script type="application/ld+json">` block, flattening `@graph` and arrays at any depth. Each item keeps the `@context` it inherited, so a copied item works on its own.
- Shows Microdata and RDFa too, converted to the same tree (and copyable as JSON-LD).
- Checks each item: required and recommended properties per rich result type, value formats (ISO dates, currency codes, absolute URLs, numeric prices), past `priceValidUntil`, and self-serving reviews. Types Google no longer shows (HowTo, sitelinks search box, FAQ outside government and health sites) are marked as such.
- Page-level checks: conflicting Organization/WebSite names, duplicate products, unresolved `@id` references.
- Marks JSON-LD that is added by JavaScript (not in the page's HTML source).
- Reports blocks that can't be parsed, including numbers like a GTIN with a leading zero, which Google can't read either.
- Search keys and values (Enter / Shift+Enter to step), filter by type, expand or collapse all, copy or download one item or everything.
- `@id` references jump to the item they point to; URLs are clickable.
- Page basics: title and description lengths, canonical, robots, language, hreflang, Open Graph and Twitter tags.
- One-click checks in Google's Rich Results Test and the Schema.org Validator.
- Light and dark mode. Alt+Shift+S opens the popup.

## Development

A vanilla MV3 extension with no build step.

### Load unpacked

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select this directory
4. Pin the extension and open it on any page with structured data

### Tests and lint

The tooling lives at the repo root, so nothing extra ships in the extension:

```bash
npm install
npm test        # node:test: rules, helpers, and extract/tree against jsdom
npm run lint    # ESLint
npm run zip     # dist/seomarkup-<version>.zip for the Chrome Web Store
```

### File layout

- `manifest.json`: MV3 manifest (`activeTab`, `scripting`, `storage`)
- `popup.html` / `popup.js`: popup UI and orchestration
- `extract.js`: `extractPage()`, injected into the tab; must stay self-contained (no imports)
- `rules.js`: Google rich result checks; pure functions, also used by `scripts/check-site-jsonld.js`
- `tree.js`: JSON tree renderer; builds the DOM with `textContent`, so page data never becomes HTML
- `utils.js`: popup helpers (JSON-LD conversion, safe `<script>` tag, summaries, error messages)
- `constants.js`: icons, URLs, changelog (keep the first entry equal to the manifest version; a test checks it)
- `styles.css`, `libs/reset/`: styles

### Permissions

`activeTab` and `scripting` run the extractor in the active tab only when the popup is opened; there are no `host_permissions` and no background script. `storage` keeps the review-prompt state and is synced across the user's devices. The extractor fetches the current page's URL once (same origin, 2.5 s timeout) to compare its JSON-LD with the HTML source; nothing is sent anywhere else.

### Releasing

1. Bump `version` in `manifest.json` and add the matching entry at the top of `CHANGELOG` in `constants.js`
2. `npm test && npm run lint`
3. `npm run zip`, then upload `dist/seomarkup-<version>.zip` in the Chrome Web Store dashboard (CI also builds the zip as an artifact)

### Manual checklist

- A page with JSON-LD shows one card per item; the first is open
- `@graph` items show separately and "Copy as `<script>` tag" includes `@context`
- Malformed JSON-LD shows the error banner with the script number and a snippet
- Microdata- or RDFa-only pages show those items under their own heading
- Restricted pages (`chrome://`, Chrome Web Store) show a plain message; `file://` explains the "Allow access to file URLs" switch
- Search highlights, Enter and Shift+Enter step through matches, Clear resets
- A page without structured data shows the empty state at once

## Credits

- Icons from [Heroicons](https://heroicons.com/)
- Logo generated with ChatGPT

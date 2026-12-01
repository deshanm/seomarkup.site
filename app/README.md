# SEOMarkup: structured data inspector (Chrome extension)

Shows the structured data on the active tab and checks it against Google's rich result requirements.

## Features

Kept simple on purpose: open it, see each item, see whether it looks good or what to fix.

- Reads every JSON-LD block (including `@graph`), plus Microdata and RDFa.
- Each item shows a plain status (**Looks good**, **N tips**, **N to fix**) and the list of issues, checked against Google's rich result requirements.
- Blocks that can't be read are reported with the script number and a snippet.
- Search, copy as JSON or as a `<script>` tag (with `@context` kept), download.
- One-click checks in Google's Rich Results Test and the Schema.org Validator.
- Light theme only; no settings.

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
- `extract.js`: `extractPage()`, injected into the tab; reads JSON-LD, Microdata and RDFa; must stay self-contained (no imports)
- `rules.js`: Google rich result checks; pure functions, also used by `scripts/check-site-jsonld.js`
- `tree.js`: JSON tree renderer; builds the DOM with `textContent`, so page data never becomes HTML
- `utils.js`: popup helpers (JSON-LD conversion, safe `<script>` tag, summaries, error messages)
- `constants.js`: icons, URLs, changelog (keep the first entry equal to the manifest version; a test checks it)
- `styles.css`, `libs/reset/`: styles

### Permissions

`activeTab` and `scripting` run the extractor in the active tab only when the popup is opened; there are no `host_permissions` and no background script. `storage` keeps the review-prompt state and is synced across the user's devices. Nothing is sent anywhere.

### Releasing

1. Bump `version` in `manifest.json` and add the matching entry at the top of `CHANGELOG` in `constants.js`
2. `npm test && npm run lint`
3. `npm run zip`, then upload `dist/seomarkup-<version>.zip` in the Chrome Web Store dashboard (CI also builds the zip as an artifact)

### Manual checklist

- A page with JSON-LD shows one card per item; the first is open
- `@graph` items show separately and "Copy as `<script>` tag" includes `@context`
- Each card shows Looks good / tips / to fix, and the issues when opened
- Malformed JSON-LD shows the error banner with the script number and a snippet
- Microdata- or RDFa-only pages show those items under their own heading
- Restricted pages (`chrome://`, Chrome Web Store) show a plain message; `file://` explains the "Allow access to file URLs" switch
- Search highlights, Enter and Shift+Enter step through matches, Clear resets
- The popup stays light when the OS is in dark mode
- A page without structured data shows the empty state at once

## Credits

- Icons from [Heroicons](https://heroicons.com/)
- Logo generated with ChatGPT

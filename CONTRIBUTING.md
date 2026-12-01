# Contributing to SEOMarkup

Thanks for your interest in contributing! This repo contains two independent subprojects:

| Directory | What it is |
|-----------|-----------|
| `app/` | The Chrome extension (plain JS, no build step) |
| `website/` | The marketing site + tools (Astro + Tailwind) |

## Before you start

- Check [open issues](../../issues) to avoid duplicate work.
- For large changes, open an issue first to align on approach.
- Follow [Conventional Commits](https://www.conventionalcommits.org/) for commit messages: `feat:`, `fix:`, `docs:`, `chore:`, etc.

---

## Chrome extension (`app/`)

### Local setup

1. Clone the repo.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `app/` directory.
5. Pin the extension and open it on any page with JSON-LD structured data.

### Before a PR

Run `npm install`, `npm test` and `npm run lint` from the repo root, then go through the manual checklist in [`app/README.md`](app/README.md). If you change the extension, bump `version` in `app/manifest.json` and add the matching `CHANGELOG` entry in `app/constants.js`.

New Google rules go in `app/rules.js` with a test in `tests/rules.test.js`.

### Extension permissions

The extension requests **only** `activeTab`, `scripting` and `storage`. Do not add `host_permissions` or other permissions without a strong reason and discussion in an issue first.

---

## Website (`website/`)

### Local setup

```bash
cd website
npm install
npm run dev          # starts at http://localhost:4321
```

### Adding an article or a generator type

See [`website/README.md`](website/README.md). In short: articles are `website/src/pages/<slug>.mdx` plus an entry in `website/src/lib/articles.ts`; generator types go in `website/src/lib/schema-validation.ts`, and matching extension checks in `app/rules.js`.

Before a PR, run `npm run check` and `npm run build` in `website/`.

### Code style

- **TypeScript** for all files under `website/src/`.
- **No invented schema rules.** Every required/recommended field in `schema-validation.ts` must cite its Google docs source URL in a comment.

---

## Pull request checklist

- [ ] Subproject affected: `app/` | `website/` | both
- [ ] If UI changes: screenshots included
- [ ] If rules changed: `npm test` passes (repo root)
- [ ] If the website changed: `npm run check` and `npm run build` pass, and `node scripts/check-site-jsonld.js website/dist` shows no errors

## Code of Conduct

This project follows the [Contributor Covenant v2.1](CODE_OF_CONDUCT.md). Please read it before participating.

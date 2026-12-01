import manifestRaw from '../../../app/manifest.json';

export const EXTENSION_VERSION: string = manifestRaw.version;
export const SITE_URL = 'https://www.seomarkup.site';
export const GITHUB_URL = 'https://github.com/deshanm/seomarkup.site';
export const LICENSE_URL = `${GITHUB_URL}/blob/main/LICENSE`;

/** Chrome Web Store listing, without tracking parameters. Use `storeUrl()` for links on the site. */
export const CHROME_STORE_URL =
  'https://chromewebstore.google.com/detail/seomarkup-structured-data/gaclifbkjcockpefkcjpgggmeolckind';

/**
 * Store link with UTM parameters, so installs can be traced to the page and spot that sent them.
 * `content` names the button (e.g. "header", "hero", "article-cta").
 */
export function storeUrl(content: string, campaign = 'website'): string {
  const params = new URLSearchParams({
    utm_source: 'seomarkup.site',
    utm_medium: 'referral',
    utm_campaign: campaign,
    utm_content: content,
  });
  return `${CHROME_STORE_URL}?${params.toString()}`;
}

/**
 * Figures shown on the Chrome Web Store listing. Update by hand when the store changes.
 * Checked 2026-12-01.
 */
export const STORE_STATS = {
  users: 4000,
  usersLabel: '4,000+',
  rating: 5.0,
  ratingCount: 10,
  checkedOn: '2026-12-01',
} as const;


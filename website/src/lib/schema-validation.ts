// Schema validation core for the Schema Generator.
// Every required/recommended field rule cites its Google docs source URL.
// Source: https://developers.google.com/search/docs/appearance/structured-data/

export type SchemaType = 'Product' | 'Article' | 'Event' | 'Organization' | 'BreadcrumbList' | 'LocalBusiness' | 'FAQPage';

export interface FieldDef {
  property: string;
  label: string;
  type: 'text' | 'url' | 'number' | 'textarea' | 'select';
  required: boolean;
  recommended: boolean;
  placeholder?: string;
  options?: string[];
  hint?: string;
  /** Google docs URL that defines this requirement */
  source: string;
}

export interface ValidationError {
  property: string;
  message: string;
}

export interface ValidationWarning {
  property: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

/** How Google treats a type in search results today. */
export interface RichResultStatus {
  kind: 'available' | 'restricted' | 'none';
  note: string;
}

// ---------------------------------------------------------------------------
// Date helpers (examples must never go stale)
// ---------------------------------------------------------------------------

/** YYYY-MM-DD in local time, `days` from today. */
export function isoDateFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today plus one year, used for example `priceValidUntil` values. */
export const nextYear = () => isoDateFromToday(365);

// ---------------------------------------------------------------------------
// Field definitions per type
// ---------------------------------------------------------------------------

const PRODUCT_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/product';
// Google needs `name` plus one of offers, review or aggregateRating. Everything else is recommended.
const PRODUCT_FIELDS: FieldDef[] = [
  { property: 'name', label: 'Product Name', type: 'text', required: true, recommended: false, placeholder: 'Classic Leather Wallet', source: PRODUCT_DOCS },
  { property: 'image', label: 'Image URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/product.jpg', hint: 'Recommended. Use a crawlable, high-quality image.', source: PRODUCT_DOCS },
  { property: 'description', label: 'Description', type: 'textarea', required: false, recommended: true, placeholder: 'Describe the product...', source: PRODUCT_DOCS },
  { property: 'sku', label: 'SKU', type: 'text', required: false, recommended: true, placeholder: 'WALLET-001', source: PRODUCT_DOCS },
  { property: 'brand', label: 'Brand Name', type: 'text', required: false, recommended: true, placeholder: 'CraftCo', source: PRODUCT_DOCS },
  { property: 'price', label: 'Price', type: 'number', required: false, recommended: true, placeholder: '49.99', hint: 'A number, without the currency sign.', source: PRODUCT_DOCS },
  { property: 'priceCurrency', label: 'Currency (ISO 4217)', type: 'text', required: false, recommended: true, placeholder: 'USD', hint: 'Use ISO 4217 codes: USD, EUR, GBP, AUD, etc.', source: PRODUCT_DOCS },
  { property: 'availability', label: 'Availability', type: 'select', required: false, recommended: true, options: ['https://schema.org/InStock', 'https://schema.org/OutOfStock', 'https://schema.org/PreOrder', 'https://schema.org/Discontinued'], source: PRODUCT_DOCS },
  { property: 'priceValidUntil', label: 'Price Valid Until (YYYY-MM-DD)', type: 'text', required: false, recommended: false, placeholder: 'YYYY-MM-DD', hint: 'Optional. Leaving it out is fine; a date in the past can stop the price from showing.', source: PRODUCT_DOCS },
  { property: 'ratingValue', label: 'Rating (1–5)', type: 'number', required: false, recommended: true, placeholder: '4.7', hint: 'Only include if ratings are visible to users on this page.', source: PRODUCT_DOCS },
  { property: 'reviewCount', label: 'Review or Rating Count', type: 'number', required: false, recommended: true, placeholder: '128', source: PRODUCT_DOCS },
];

const ARTICLE_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/article';
// Google lists no required properties for Article; all of these are recommended.
const ARTICLE_FIELDS: FieldDef[] = [
  { property: 'headline', label: 'Headline', type: 'text', required: false, recommended: true, placeholder: 'Getting Started with JSON-LD', source: ARTICLE_DOCS },
  { property: 'image', label: 'Image URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/article-image.jpg', hint: 'Google suggests large images (at least 50K pixels when multiplying width and height).', source: ARTICLE_DOCS },
  { property: 'datePublished', label: 'Date Published (YYYY-MM-DD)', type: 'text', required: false, recommended: true, placeholder: '2026-05-01', source: ARTICLE_DOCS },
  { property: 'dateModified', label: 'Date Modified (YYYY-MM-DD)', type: 'text', required: false, recommended: true, placeholder: '2026-05-10', source: ARTICLE_DOCS },
  { property: 'authorName', label: 'Author Name', type: 'text', required: false, recommended: true, placeholder: 'Jane Smith', source: ARTICLE_DOCS },
  { property: 'authorUrl', label: 'Author Profile URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/authors/jane', source: ARTICLE_DOCS },
  { property: 'publisherName', label: 'Publisher Name', type: 'text', required: false, recommended: false, placeholder: 'Example Blog', source: ARTICLE_DOCS },
  { property: 'publisherLogo', label: 'Publisher Logo URL', type: 'url', required: false, recommended: false, placeholder: 'https://example.com/logo.png', source: ARTICLE_DOCS },
  { property: 'description', label: 'Description', type: 'textarea', required: false, recommended: false, placeholder: 'A brief summary of the article...', source: ARTICLE_DOCS },
];

const EVENT_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/event';
const EVENT_FIELDS: FieldDef[] = [
  { property: 'name', label: 'Event Name', type: 'text', required: true, recommended: false, placeholder: 'Structured Data Workshop', source: EVENT_DOCS },
  { property: 'startDate', label: 'Start (YYYY-MM-DDTHH:MM)', type: 'text', required: true, recommended: false, placeholder: '2027-09-15T19:00', hint: 'ISO 8601. Add a UTC offset (e.g. +01:00) for exact times.', source: EVENT_DOCS },
  { property: 'locationName', label: 'Venue Name', type: 'text', required: true, recommended: false, placeholder: 'Town Hall', hint: 'For online events, leave the venue empty and fill in the online URL.', source: EVENT_DOCS },
  { property: 'addressLocality', label: 'City', type: 'text', required: false, recommended: true, placeholder: 'London', source: EVENT_DOCS },
  { property: 'addressCountry', label: 'Country (ISO 3166)', type: 'text', required: false, recommended: true, placeholder: 'GB', source: EVENT_DOCS },
  { property: 'onlineUrl', label: 'Online Event URL', type: 'url', required: false, recommended: false, placeholder: 'https://example.com/livestream', source: EVENT_DOCS },
  { property: 'endDate', label: 'End (YYYY-MM-DDTHH:MM)', type: 'text', required: false, recommended: true, placeholder: '2027-09-15T22:00', source: EVENT_DOCS },
  { property: 'eventStatus', label: 'Event Status', type: 'select', required: false, recommended: true, options: ['https://schema.org/EventScheduled', 'https://schema.org/EventCancelled', 'https://schema.org/EventPostponed', 'https://schema.org/EventRescheduled', 'https://schema.org/EventMovedOnline'], source: EVENT_DOCS },
  { property: 'description', label: 'Description', type: 'textarea', required: false, recommended: true, placeholder: 'What the event is about...', source: EVENT_DOCS },
  { property: 'image', label: 'Image URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/event.jpg', source: EVENT_DOCS },
  { property: 'price', label: 'Ticket Price', type: 'number', required: false, recommended: true, placeholder: '25', source: EVENT_DOCS },
  { property: 'priceCurrency', label: 'Currency (ISO 4217)', type: 'text', required: false, recommended: true, placeholder: 'GBP', source: EVENT_DOCS },
  { property: 'ticketUrl', label: 'Ticket URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/tickets', source: EVENT_DOCS },
  { property: 'organizerName', label: 'Organizer Name', type: 'text', required: false, recommended: true, placeholder: 'Example Co.', source: EVENT_DOCS },
];

const ORG_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/organization';
// Google lists no required properties for Organization.
const ORGANIZATION_FIELDS: FieldDef[] = [
  { property: 'name', label: 'Organization Name', type: 'text', required: false, recommended: true, placeholder: 'Example Co.', source: ORG_DOCS },
  { property: 'url', label: 'Website URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com', source: ORG_DOCS },
  { property: 'logo', label: 'Logo URL', type: 'url', required: false, recommended: true, placeholder: 'https://example.com/logo.png', hint: 'At least 112×112px, crawlable.', source: ORG_DOCS },
  { property: 'description', label: 'Description', type: 'textarea', required: false, recommended: true, placeholder: 'What the organization does...', source: ORG_DOCS },
  { property: 'sameAs', label: 'Profiles (one URL per line)', type: 'textarea', required: false, recommended: true, placeholder: 'https://www.linkedin.com/company/example\nhttps://github.com/example', source: ORG_DOCS },
  { property: 'telephone', label: 'Phone', type: 'text', required: false, recommended: false, placeholder: '+44-20-7946-0000', source: ORG_DOCS },
  { property: 'email', label: 'Email', type: 'text', required: false, recommended: false, placeholder: 'hello@example.com', source: ORG_DOCS },
];

const BREADCRUMB_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/breadcrumb';
const BREADCRUMB_FIELDS: FieldDef[] = [1, 2, 3, 4].flatMap(i => [
  { property: `crumb${i}Name`, label: `Level ${i} Name`, type: 'text' as const, required: i <= 2, recommended: false, placeholder: ['Home', 'Blog', 'Guides', 'JSON-LD Guide'][i - 1], source: BREADCRUMB_DOCS },
  { property: `crumb${i}Url`, label: `Level ${i} URL`, type: 'url' as const, required: i === 1, recommended: i > 1, placeholder: ['https://example.com/', 'https://example.com/blog/', 'https://example.com/blog/guides/', 'https://example.com/blog/guides/json-ld'][i - 1], hint: i > 1 ? 'Optional for the last level (the current page).' : undefined, source: BREADCRUMB_DOCS },
]);

const LOCAL_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/local-business';
// No rating fields: self-serving reviews on LocalBusiness/Organization are not eligible for review stars (since 2019).
const LOCAL_BUSINESS_FIELDS: FieldDef[] = [
  { property: 'name', label: 'Business Name', type: 'text', required: true, recommended: false, placeholder: 'The Corner Café', source: LOCAL_DOCS },
  { property: 'streetAddress', label: 'Street Address', type: 'text', required: true, recommended: false, placeholder: '123 Main St', source: LOCAL_DOCS },
  { property: 'addressLocality', label: 'City', type: 'text', required: true, recommended: false, placeholder: 'Springfield', source: LOCAL_DOCS },
  { property: 'addressCountry', label: 'Country (ISO 3166)', type: 'text', required: true, recommended: false, placeholder: 'US', hint: 'Two-letter ISO 3166 code: US, GB, AU, DE, etc.', source: LOCAL_DOCS },
  { property: 'url', label: 'Website URL', type: 'url', required: false, recommended: true, placeholder: 'https://cornercafe.example.com', source: LOCAL_DOCS },
  { property: 'telephone', label: 'Phone Number', type: 'text', required: false, recommended: true, placeholder: '+1-555-123-4567', source: LOCAL_DOCS },
  { property: 'addressRegion', label: 'State / Region', type: 'text', required: false, recommended: true, placeholder: 'IL', source: LOCAL_DOCS },
  { property: 'postalCode', label: 'Postal / ZIP Code', type: 'text', required: false, recommended: true, placeholder: '62701', source: LOCAL_DOCS },
  { property: 'image', label: 'Business Image URL', type: 'url', required: false, recommended: true, placeholder: 'https://cornercafe.example.com/photo.jpg', source: LOCAL_DOCS },
];

const FAQ_DOCS = 'https://developers.google.com/search/docs/appearance/structured-data/faqpage';
const FAQ_FIELDS: FieldDef[] = [1, 2, 3].flatMap(i => [
  { property: `q${i}`, label: `Question ${i}`, type: 'text' as const, required: i === 1, recommended: false, placeholder: i === 1 ? 'What is JSON-LD?' : 'Another question (optional)...', source: FAQ_DOCS },
  { property: `a${i}`, label: `Answer ${i}`, type: 'textarea' as const, required: i === 1, recommended: false, placeholder: 'The answer, as shown on the page...', source: FAQ_DOCS },
]);

export const SCHEMA_FIELDS: Record<SchemaType, FieldDef[]> = {
  Product: PRODUCT_FIELDS,
  Article: ARTICLE_FIELDS,
  Event: EVENT_FIELDS,
  Organization: ORGANIZATION_FIELDS,
  BreadcrumbList: BREADCRUMB_FIELDS,
  LocalBusiness: LOCAL_BUSINESS_FIELDS,
  FAQPage: FAQ_FIELDS,
};

export const SCHEMA_TITLES: Record<SchemaType, string> = {
  Product: 'Product',
  Article: 'Article',
  Event: 'Event',
  Organization: 'Organization',
  BreadcrumbList: 'Breadcrumbs',
  LocalBusiness: 'Local Business',
  FAQPage: 'FAQ Page',
};

export const SCHEMA_DOCS: Record<SchemaType, string> = {
  Product: PRODUCT_DOCS,
  Article: ARTICLE_DOCS,
  Event: EVENT_DOCS,
  Organization: ORG_DOCS,
  BreadcrumbList: BREADCRUMB_DOCS,
  LocalBusiness: LOCAL_DOCS,
  FAQPage: FAQ_DOCS,
};

export const RICH_RESULT_STATUS: Record<SchemaType, RichResultStatus> = {
  Product: { kind: 'available', note: 'Product snippets and merchant listings.' },
  Article: { kind: 'available', note: 'Article title, image and date in Google results.' },
  Event: { kind: 'available', note: 'Event listings with date and venue.' },
  Organization: { kind: 'available', note: 'Helps Google pick your logo and organization details; no visual rich result of its own.' },
  BreadcrumbList: { kind: 'available', note: 'A readable path in the search snippet.' },
  LocalBusiness: { kind: 'available', note: 'Business details such as address and phone. No review stars for your own business (self-serving reviews are not eligible).' },
  FAQPage: { kind: 'restricted', note: 'Since August 2023 Google shows FAQ rich results only for well-known government and health sites. The markup is still valid.' },
};

// ---------------------------------------------------------------------------
// JSON-LD builders
// ---------------------------------------------------------------------------

/** Remove empty strings, empty arrays and objects that hold nothing but `@type`. */
export function prune<T>(value: T): T | undefined {
  if (typeof value === 'string') return (value.trim() === '' ? undefined : value) as T | undefined;
  if (Array.isArray(value)) {
    const arr = value.map(v => prune(v)).filter(v => v !== undefined);
    return (arr.length ? arr : undefined) as T | undefined;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const p = prune(v);
      if (p !== undefined) out[k] = p;
    }
    const keys = Object.keys(out).filter(k => k !== '@type' && k !== '@context');
    return (keys.length ? out : undefined) as T | undefined;
  }
  return value ?? undefined;
}

const v = (values: Record<string, string>, key: string) => (values[key] || '').trim();

/** Numbers go out as numbers when they parse cleanly, otherwise as typed (so validation can flag them). */
function num(raw: string): number | string {
  if (raw === '') return '';
  const n = Number(raw);
  return Number.isFinite(n) ? n : raw;
}

function withContext(type: string, body: Record<string, unknown>): object {
  return { '@context': 'https://schema.org', '@type': type, ...(prune(body) ?? {}) };
}

export function buildProductJsonLd(values: Record<string, string>): object {
  const rating = v(values, 'ratingValue');
  const count = v(values, 'reviewCount');
  return withContext('Product', {
    name: v(values, 'name'),
    image: v(values, 'image'),
    description: v(values, 'description'),
    sku: v(values, 'sku'),
    brand: { '@type': 'Brand', name: v(values, 'brand') },
    offers: {
      '@type': 'Offer',
      price: num(v(values, 'price')),
      priceCurrency: v(values, 'priceCurrency'),
      availability: v(values, 'availability'),
      priceValidUntil: v(values, 'priceValidUntil'),
    },
    aggregateRating: rating && count ? {
      '@type': 'AggregateRating',
      ratingValue: num(rating),
      reviewCount: num(count),
    } : undefined,
  });
}

export function buildArticleJsonLd(values: Record<string, string>): object {
  return withContext('Article', {
    headline: v(values, 'headline'),
    image: v(values, 'image'),
    datePublished: v(values, 'datePublished'),
    dateModified: v(values, 'dateModified'),
    author: { '@type': 'Person', name: v(values, 'authorName'), url: v(values, 'authorUrl') },
    publisher: {
      '@type': 'Organization',
      name: v(values, 'publisherName'),
      logo: { '@type': 'ImageObject', url: v(values, 'publisherLogo') },
    },
    description: v(values, 'description'),
  });
}

export function buildEventJsonLd(values: Record<string, string>): object {
  const venue = v(values, 'locationName');
  const online = v(values, 'onlineUrl');
  const place = {
    '@type': 'Place',
    name: venue,
    address: {
      '@type': 'PostalAddress',
      addressLocality: v(values, 'addressLocality'),
      addressCountry: v(values, 'addressCountry'),
    },
  };
  const virtual = { '@type': 'VirtualLocation', url: online };
  const mode = venue && online ? 'https://schema.org/MixedEventAttendanceMode'
    : online ? 'https://schema.org/OnlineEventAttendanceMode'
    : venue ? 'https://schema.org/OfflineEventAttendanceMode' : '';
  return withContext('Event', {
    name: v(values, 'name'),
    startDate: v(values, 'startDate'),
    endDate: v(values, 'endDate'),
    eventStatus: v(values, 'eventStatus'),
    eventAttendanceMode: mode,
    location: venue && online ? [place, virtual] : online ? virtual : place,
    description: v(values, 'description'),
    image: v(values, 'image'),
    offers: {
      '@type': 'Offer',
      price: num(v(values, 'price')),
      priceCurrency: v(values, 'priceCurrency'),
      url: v(values, 'ticketUrl'),
    },
    organizer: { '@type': 'Organization', name: v(values, 'organizerName') },
  });
}

export function buildOrganizationJsonLd(values: Record<string, string>): object {
  return withContext('Organization', {
    name: v(values, 'name'),
    url: v(values, 'url'),
    logo: v(values, 'logo'),
    description: v(values, 'description'),
    sameAs: v(values, 'sameAs').split(/\s*\n\s*/),
    telephone: v(values, 'telephone'),
    email: v(values, 'email'),
  });
}

export function buildBreadcrumbJsonLd(values: Record<string, string>): object {
  const items: Record<string, unknown>[] = [];
  for (let i = 1; i <= 4; i++) {
    const name = v(values, `crumb${i}Name`);
    if (!name) continue;
    items.push({ '@type': 'ListItem', position: items.length + 1, name, item: v(values, `crumb${i}Url`) });
  }
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(it => prune(it)) };
}

export function buildLocalBusinessJsonLd(values: Record<string, string>): object {
  return withContext('LocalBusiness', {
    name: v(values, 'name'),
    address: {
      '@type': 'PostalAddress',
      streetAddress: v(values, 'streetAddress'),
      addressLocality: v(values, 'addressLocality'),
      addressRegion: v(values, 'addressRegion'),
      postalCode: v(values, 'postalCode'),
      addressCountry: v(values, 'addressCountry'),
    },
    url: v(values, 'url'),
    telephone: v(values, 'telephone'),
    image: v(values, 'image'),
  });
}

export function buildFaqJsonLd(values: Record<string, string>): object {
  const questions = [];
  for (let i = 1; i <= 3; i++) {
    const q = v(values, `q${i}`);
    const a = v(values, `a${i}`);
    if (q && a) {
      questions.push({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } });
    }
  }
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: questions };
}

export const BUILDERS: Record<SchemaType, (values: Record<string, string>) => object> = {
  Product: buildProductJsonLd,
  Article: buildArticleJsonLd,
  Event: buildEventJsonLd,
  Organization: buildOrganizationJsonLd,
  BreadcrumbList: buildBreadcrumbJsonLd,
  LocalBusiness: buildLocalBusinessJsonLd,
  FAQPage: buildFaqJsonLd,
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const isNumber = (s: string) => s !== '' && Number.isFinite(Number(s));
const isAbsoluteUrl = (s: string) => /^https?:\/\/[^\s]+$/i.test(s);

export function validateSchema(type: SchemaType, values: Record<string, string>): ValidationResult {
  const fields = SCHEMA_FIELDS[type];
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  const err = (property: string, message: string) => errors.push({ property, message });
  const warn = (property: string, message: string) => warnings.push({ property, message });

  for (const field of fields) {
    const val = v(values, field.property);
    if (field.required && !val) err(field.property, `${field.label} is required.`);
    if (val && field.type === 'url' && !isAbsoluteUrl(val)) warn(field.property, 'Use an absolute URL starting with https://.');
    if (val && field.type === 'number' && !isNumber(val)) err(field.property, 'Must be a number (e.g. 49.99), without currency signs or commas.');
  }

  const checkCurrency = (key: string) => {
    const c = v(values, key);
    if (c && !/^[A-Z]{3}$/.test(c)) warn(key, 'Currency should be a 3-letter ISO 4217 code (e.g. USD, GBP).');
  };

  if (type === 'Product') {
    const price = v(values, 'price');
    if (price && !v(values, 'priceCurrency')) err('priceCurrency', 'Currency is required when price is set.');
    checkCurrency('priceCurrency');
    const rating = v(values, 'ratingValue');
    const count = v(values, 'reviewCount');
    if (!price && !(rating && count)) err('price', 'Google needs an offer (price) or a rating with a count.');
    if (rating && !count) warn('reviewCount', 'A review or rating count is needed for star ratings.');
    if (count && !rating) warn('ratingValue', 'Rating value is needed when a count is set.');
    if (rating && isNumber(rating) && (Number(rating) < 1 || Number(rating) > 5)) warn('ratingValue', 'Rating value should be between 1 and 5 (the default scale).');
    const until = v(values, 'priceValidUntil');
    if (until) {
      if (!ISO_DATE.test(until)) warn('priceValidUntil', 'Use YYYY-MM-DD.');
      else if (until < isoDateFromToday(0)) err('priceValidUntil', 'This date is in the past, so Google may treat the price as expired. Use a future date or leave it out.');
    }
  }

  if (type === 'Article') {
    for (const key of ['datePublished', 'dateModified']) {
      const d = v(values, key);
      if (d && !ISO_DATETIME.test(d)) warn(key, 'Use ISO 8601 format: YYYY-MM-DD.');
    }
    if (!v(values, 'headline')) warn('headline', 'A headline is recommended.');
    if (!v(values, 'image')) warn('image', 'An image is recommended for article features.');
  }

  if (type === 'Event') {
    for (const key of ['startDate', 'endDate']) {
      const d = v(values, key);
      if (d && !ISO_DATETIME.test(d)) warn(key, 'Use ISO 8601: YYYY-MM-DD or YYYY-MM-DDTHH:MM.');
    }
    if (!v(values, 'locationName') && v(values, 'onlineUrl')) {
      // An online-only event is fine: drop the venue requirement.
      const i = errors.findIndex(e => e.property === 'locationName');
      if (i >= 0) errors.splice(i, 1);
    }
    if (v(values, 'price') && !v(values, 'priceCurrency')) err('priceCurrency', 'Currency is required when price is set.');
    checkCurrency('priceCurrency');
  }

  if (type === 'BreadcrumbList') {
    for (let i = 1; i <= 4; i++) {
      const name = v(values, `crumb${i}Name`);
      const url = v(values, `crumb${i}Url`);
      if (url && !name) err(`crumb${i}Name`, 'Each level with a URL needs a name.');
      const later = [i + 1, i + 2, i + 3].some(j => j <= 4 && v(values, `crumb${j}Name`));
      if (name && !url && later) err(`crumb${i}Url`, 'Every level except the last needs a URL.');
    }
  }

  if (type === 'LocalBusiness' || type === 'Event') {
    const country = v(values, 'addressCountry');
    if (country && !/^[A-Z]{2}$/.test(country)) warn('addressCountry', 'Country should be a 2-letter ISO 3166 code (e.g. US, GB).');
  }

  if (type === 'FAQPage') {
    for (let i = 1; i <= 3; i++) {
      const q = v(values, `q${i}`);
      const a = v(values, `a${i}`);
      if (q && !a) err(`a${i}`, 'This question has no answer, so it would be left out.');
      if (a && !q) err(`q${i}`, 'This answer has no question, so it would be left out.');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

import { useState } from 'preact/hooks';
import type { JSX } from 'preact';

export type SerpSchema = { '@type': string | string[]; [key: string]: unknown };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function str(v: unknown): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && v !== null && 'name' in v)
    return (v as Record<string, unknown>).name as string;
  return String(v);
}

type Obj = Record<string, unknown>;

/** First item when a property holds an array. */
function first(v: unknown): unknown {
  return Array.isArray(v) ? v[0] : v;
}

function asObj(v: unknown): Obj {
  const f = first(v);
  return f && typeof f === 'object' ? (f as Obj) : {};
}

/** Price and currency from `offers`, which may be an Offer, an AggregateOffer or an array of either. */
export function offerSummary(offers: unknown): { price?: string; currency?: string; availability?: string } {
  const list = (Array.isArray(offers) ? offers : offers ? [offers] : []).filter(o => o && typeof o === 'object') as Obj[];
  for (const o of list) {
    const price = o.price ?? o.lowPrice ?? asObj(o.priceSpecification).price;
    if (price !== undefined && price !== null && price !== '') {
      const high = o.highPrice;
      return {
        price: high !== undefined && o.lowPrice !== undefined ? `${o.lowPrice}–${high}` : String(price),
        currency: (o.priceCurrency ?? asObj(o.priceSpecification).priceCurrency) as string | undefined,
        availability: o.availability as string | undefined,
      };
    }
  }
  return { availability: list[0]?.availability as string | undefined };
}

/** Rating value and count; Google accepts either `reviewCount` or `ratingCount`. */
function ratingOf(v: unknown): { rating: number | null; count?: unknown } {
  const agg = asObj(v);
  const rating = agg.ratingValue !== undefined ? parseFloat(String(agg.ratingValue)) : NaN;
  return { rating: Number.isFinite(rating) ? rating : null, count: agg.reviewCount ?? agg.ratingCount };
}

/** Parse ISO dates; date-only strings are read as local dates, not UTC midnight (which shows a day early in the Americas). */
export function parseDate(v: unknown): Date | null {
  if (typeof v !== 'string' || !v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

// Approximate desktop limits: titles are cut at about 600px (20px arial), descriptions at about 920px (14px arial, two lines).
const TITLE_PX = 600;
const DESC_PX = 920;
let ctx: CanvasRenderingContext2D | null | undefined;

function measure(text: string, font: string): number {
  if (ctx === undefined) {
    ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  if (!ctx) return text.length * (font.startsWith('20') ? 9.5 : 6.6); // rough fallback while rendering on the server
  ctx.font = font;
  return ctx.measureText(text).width;
}

/** Cut `text` with an ellipsis so it fits `maxPx` in `font`, the way Google truncates snippets. */
export function truncatePx(text: string, maxPx: number, font: string): { text: string; cut: boolean } {
  if (measure(text, font) <= maxPx) return { text, cut: false };
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(text.slice(0, mid) + ' …', font) <= maxPx) lo = mid; else hi = mid - 1;
  }
  const cutAt = text.lastIndexOf(' ', lo) > lo * 0.7 ? text.lastIndexOf(' ', lo) : lo;
  return { text: text.slice(0, cutAt).trimEnd() + ' …', cut: true };
}

function SerpTitle({ text, fallback }: { text: string; fallback: string }) {
  const { text: shown, cut } = truncatePx(text || fallback, TITLE_PX, '20px arial');
  return (
    <div style={{ fontSize: 20, color: '#1a0dab', lineHeight: 1.3, marginBottom: 5 }} title={cut ? text : undefined}>{shown}</div>
  );
}

function SerpDescription({ text }: { text: string }) {
  if (!text) return null;
  const { text: shown } = truncatePx(text, DESC_PX, '14px arial');
  return <div style={{ fontSize: 14, color: '#4d5156', lineHeight: 1.58, marginTop: 3 }}>{shown}</div>;
}

function Stars({ value, max = 5 }: { value: number; max?: number }) {
  const full = Math.round(value);
  return (
    <span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} style={{ color: i < full ? '#f59e0b' : '#d1d5db' }}>★</span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// SERP mock renderers
// ---------------------------------------------------------------------------

function ProductMock({ s }: { s: SerpSchema }) {
  const { price, currency, availability } = offerSummary(s.offers);
  const avail = (availability || '').replace(/^https?:\/\/schema\.org\//, '');
  const { rating, count } = ratingOf(s.aggregateRating);
  const imgRaw = first(s.image);
  const img = typeof imgRaw === 'string' ? imgRaw : typeof imgRaw === 'object' && imgRaw ? (imgRaw as Obj).url as string : null;

  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        {img && (
          <img src={img} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: '#4d5156', marginBottom: 3 }}>yoursite.com › products</div>
          <SerpTitle text={str(s.name)} fallback="Product Name" />
          {price && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 5 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#202124' }}>{currency || ''} {price}</span>
              {avail === 'InStock' && <span style={{ fontSize: 12, color: '#0d652d', background: '#e6f4ea', borderRadius: 4, padding: '2px 7px' }}>In stock</span>}
              {avail === 'OutOfStock' && <span style={{ fontSize: 12, color: '#c5221f', background: '#fce8e6', borderRadius: 4, padding: '2px 7px' }}>Out of stock</span>}
              {avail === 'PreOrder' && <span style={{ fontSize: 12, color: '#1558d6', background: '#e8f0fe', borderRadius: 4, padding: '2px 7px' }}>Pre-order</span>}
            </div>
          )}
          {rating !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
              <span style={{ fontWeight: 700, color: '#202124' }}>{rating.toFixed(1)}</span>
              <Stars value={rating} />
              {count ? <span style={{ color: '#70757a' }}>({String(count)})</span> : null}
            </div>
          )}
          <SerpDescription text={str(s.description)} />
        </div>
      </div>
    </div>
  );
}

function FaqMock({ s }: { s: SerpSchema }) {
  const [open, setOpen] = useState<number | null>(0);
  const items = ((s.mainEntity as unknown[]) || []).slice(0, 4);
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580 }}>
      <div style={{ fontSize: 11, color: '#4d5156', marginBottom: 3 }}>yoursite.com</div>
      <div style={{ fontSize: 20, color: '#1a0dab', marginBottom: 6 }}>Your page title</div>
      <div style={{ fontSize: 12, color: '#202124', background: '#f3f4f6', borderRadius: 4, padding: '6px 8px', marginBottom: 10 }}>
        Google shows FAQ rich results only for well-known government and health sites (since August 2023). Other sites get a normal result.
      </div>
      {items.length === 0 && (
        <div style={{ color: '#9ca3af', fontSize: 13, padding: '8px 0' }}>
          Add at least one question and answer to preview the FAQ rich result.
        </div>
      )}
      {items.map((item: unknown, i: number) => {
        const q = item as Record<string, unknown>;
        const ans = (q.acceptedAnswer as Record<string, unknown>)?.text as string || '';
        const isOpen = open === i;
        return (
          <div key={i} style={{ borderTop: '1px solid #e5e7eb' }}>
            <button onClick={() => setOpen(isOpen ? null : i)}
              style={{ width: '100%', textAlign: 'left', padding: '11px 4px', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 15, color: '#202124' }}>
              <span>{str(q.name)}</span>
              <span style={{ fontSize: 16, color: '#70757a', flexShrink: 0, marginLeft: 8 }}>{isOpen ? '▲' : '▼'}</span>
            </button>
            {isOpen && <div style={{ padding: '2px 4px 12px', fontSize: 14, color: '#4d5156', lineHeight: 1.55 }}>{ans}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ArticleMock({ s }: { s: SerpSchema }) {
  const publisher = str((s.publisher as Record<string, unknown>)?.name) || 'Publisher';
  const imgRaw = first(s.image);
  const img = typeof imgRaw === 'string' ? imgRaw : typeof imgRaw === 'object' && imgRaw ? (imgRaw as Obj).url as string : null;
  const date = parseDate(s.datePublished)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '';
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', maxWidth: 360 }}>
      {img && <img src={img} alt="" style={{ width: '100%', height: 180, objectFit: 'cover' }}
        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />}
      <div style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 7 }}>
          <span style={{ fontSize: 12, color: '#4d5156', fontWeight: 600 }}>{publisher}</span>
          {date && <span style={{ fontSize: 12, color: '#70757a' }}>· {date}</span>}
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#202124', lineHeight: 1.4 }}>
          {str(s.headline) || 'Article Headline'}
        </div>
      </div>
    </div>
  );
}

function LocalBusinessMock({ s }: { s: SerpSchema }) {
  const addr = asObj(s.address);
  const addrStr = [str(addr.streetAddress), str(addr.addressLocality), str(addr.addressRegion)].filter(Boolean).join(', ');
  const { rating, count } = ratingOf(s.aggregateRating);
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580 }}>
      <div style={{ fontSize: 11, color: '#4d5156', marginBottom: 3 }}>yoursite.com</div>
      <SerpTitle text={str(s.name)} fallback="Business Name" />
      {rating !== null && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5, fontSize: 13 }}>
          <span style={{ fontWeight: 700, color: '#202124' }}>{rating.toFixed(1)}</span>
          <Stars value={rating} />
          {count ? <span style={{ color: '#70757a' }}>({String(count)} reviews)</span> : null}
        </div>
      )}
      {addrStr && <div style={{ fontSize: 13, color: '#4d5156' }}>{addrStr}</div>}
      {s.telephone && <div style={{ fontSize: 13, color: '#4d5156', marginTop: 3 }}>{str(s.telephone)}</div>}
    </div>
  );
}

function RecipeMock({ s }: { s: SerpSchema }) {
  const { rating, count } = ratingOf(s.aggregateRating);
  const imgRaw = first(s.image);
  const img = typeof imgRaw === 'string' ? imgRaw : typeof imgRaw === 'object' && imgRaw ? (imgRaw as Obj).url as string : null;
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', maxWidth: 360 }}>
      {img && <img src={img} alt="" style={{ width: '100%', height: 170, objectFit: 'cover' }}
        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />}
      <div style={{ padding: 14 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#202124', marginBottom: 6 }}>{str(s.name) || 'Recipe Name'}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 13, color: '#70757a' }}>
          {typeof s.totalTime === 'string' && <span>{s.totalTime.replace('PT', '').replace('H', ' hr ').replace('M', ' min').trim()}</span>}
          {s.recipeYield && <span>{str(s.recipeYield)}</span>}
          {rating !== null && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Stars value={rating} /> {rating.toFixed(1)} {count ? `(${String(count)})` : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function EventMock({ s }: { s: SerpSchema }) {
  const loc = asObj(s.location);
  const addr = asObj(loc.address);
  const locStr = [str(loc.name), str(addr.addressLocality), str(addr.addressCountry)].filter(Boolean).join(', ');
  const startDate = parseDate(s.startDate)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) ?? '';
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580 }}>
      <div style={{ fontSize: 11, color: '#4d5156', marginBottom: 3 }}>yoursite.com</div>
      <SerpTitle text={str(s.name)} fallback="Event Name" />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 13, color: '#4d5156' }}>
        {startDate && <span>{startDate}</span>}
        {locStr && <span>{locStr}</span>}
      </div>
      <SerpDescription text={str(s.description)} />
    </div>
  );
}

function BreadcrumbMock({ s }: { s: SerpSchema }) {
  const items = (Array.isArray(s.itemListElement) ? s.itemListElement : []) as Obj[];
  const names = [...items].sort((a, b) => Number(a.position) - Number(b.position)).map(i => str(i.name) || str(asObj(i.item).name)).filter(Boolean);
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580 }}>
      <div style={{ fontSize: 12, color: '#4d5156', marginBottom: 3 }}>
        {names.length ? `yoursite.com › ${names.slice(1).join(' › ')}` : 'yoursite.com'}
      </div>
      <SerpTitle text="" fallback="Your page title" />
    </div>
  );
}

function OrganizationMock({ s }: { s: SerpSchema }) {
  const logo = typeof s.logo === 'string' ? s.logo : str(asObj(s.logo).url);
  return (
    <div style={{ fontFamily: 'arial,sans-serif', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, maxWidth: 580, display: 'flex', gap: 12 }}>
      {logo && <img src={logo} alt="" style={{ width: 48, height: 48, objectFit: 'contain', flexShrink: 0 }}
        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />}
      <div style={{ minWidth: 0 }}>
        <SerpTitle text={str(s.name)} fallback="Organization Name" />
        <SerpDescription text={str(s.description)} />
        <div style={{ fontSize: 12, color: '#70757a', marginTop: 6 }}>Organization markup has no rich result of its own; Google may use it for your logo and knowledge panel.</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Eligibility checks
// ---------------------------------------------------------------------------

export interface Check { label: string; pass: boolean; note?: string }

function checksProduct(s: SerpSchema): Check[] {
  const { price, currency } = offerSummary(s.offers);
  const { rating, count } = ratingOf(s.aggregateRating);
  const hasOffer = !!price;
  return [
    { label: 'name', pass: !!s.name, note: 'Required' },
    { label: 'offers, review or aggregateRating', pass: hasOffer || !!s.review || rating !== null, note: 'Required: at least one' },
    { label: 'offers.price', pass: hasOffer, note: 'Needed for price display (price or lowPrice)' },
    { label: 'offers.priceCurrency', pass: !!currency, note: 'Needed for price display' },
    { label: 'image', pass: !!s.image, note: 'Recommended' },
    { label: 'aggregateRating', pass: rating !== null && !!count, note: 'Enables review stars (needs reviewCount or ratingCount)' },
  ];
}
function checksFaq(s: SerpSchema): Check[] {
  const items = Array.isArray(s.mainEntity) ? s.mainEntity : s.mainEntity ? [s.mainEntity] : [];
  return [
    { label: 'mainEntity', pass: items.length >= 1, note: 'At least 1 Q&A required' },
    { label: 'all answers present', pass: items.length > 0 && items.every((q: unknown) => {
      const o = asObj(q);
      return o.name && asObj(o.acceptedAnswer).text;
    }), note: 'Every question needs an answer' },
    { label: 'site type', pass: false, note: 'FAQ rich results are limited to well-known government and health sites' },
  ];
}
function checksArticle(s: SerpSchema): Check[] {
  // Google lists no required properties for Article.
  return [
    { label: 'headline', pass: !!s.headline, note: 'Recommended' },
    { label: 'image', pass: !!s.image, note: 'Recommended' },
    { label: 'datePublished', pass: !!s.datePublished, note: 'Recommended' },
    { label: 'dateModified', pass: !!s.dateModified, note: 'Recommended' },
    { label: 'author', pass: !!s.author, note: 'Recommended' },
  ];
}
function checksLocalBusiness(s: SerpSchema): Check[] {
  const addr = asObj(s.address);
  return [
    { label: 'name', pass: !!s.name, note: 'Required' },
    { label: 'address', pass: !!(addr.streetAddress || addr.addressLocality), note: 'Required' },
    { label: 'telephone', pass: !!s.telephone, note: 'Recommended' },
    { label: 'url', pass: !!s.url, note: 'Recommended' },
  ];
}
function checksRecipe(s: SerpSchema): Check[] {
  return [
    { label: 'name', pass: !!s.name, note: 'Required' },
    { label: 'image', pass: !!s.image, note: 'Required' },
    { label: 'author', pass: !!s.author, note: 'Recommended' },
    { label: 'recipeIngredient', pass: !!s.recipeIngredient, note: 'Recommended' },
    { label: 'recipeInstructions', pass: !!s.recipeInstructions, note: 'Recommended' },
    { label: 'totalTime', pass: !!s.totalTime, note: 'Enables time display' },
  ];
}
function checksEvent(s: SerpSchema): Check[] {
  const start = parseDate(s.startDate);
  return [
    { label: 'name', pass: !!s.name, note: 'Required' },
    { label: 'startDate', pass: !!start, note: 'Required (ISO 8601)' },
    { label: 'startDate in the future', pass: !!start && start.getTime() > Date.now(), note: 'Past events are not shown' },
    { label: 'location', pass: !!s.location, note: 'Required' },
    { label: 'offers', pass: !!s.offers, note: 'Recommended: enables ticket link' },
  ];
}
function checksBreadcrumb(s: SerpSchema): Check[] {
  const items = (Array.isArray(s.itemListElement) ? s.itemListElement : []) as Obj[];
  return [
    { label: 'itemListElement', pass: items.length >= 2, note: 'At least two ListItems' },
    { label: 'position and name', pass: items.length > 0 && items.every(i => i.position !== undefined && (i.name || asObj(i.item).name)), note: 'Required on every item' },
    { label: 'item URL', pass: items.length > 0 && items.slice(0, -1).every(i => !!i.item), note: 'Required except on the last item' },
  ];
}
function checksOrganization(s: SerpSchema): Check[] {
  return [
    { label: 'name', pass: !!s.name, note: 'Recommended' },
    { label: 'url', pass: !!s.url, note: 'Recommended' },
    { label: 'logo', pass: !!s.logo, note: 'Recommended (at least 112×112px)' },
    { label: 'sameAs', pass: !!s.sameAs, note: 'Recommended' },
  ];
}

// ---------------------------------------------------------------------------
// Type routing
// ---------------------------------------------------------------------------

// Components (not plain functions) so hooks inside work and JSX call is correct
const MOCKS: Record<string, (props: { s: SerpSchema }) => JSX.Element> = {
  Product: ({ s }) => <ProductMock s={s} />,
  FAQPage: ({ s }) => <FaqMock s={s} />,
  Recipe: ({ s }) => <RecipeMock s={s} />,
  Article: ({ s }) => <ArticleMock s={s} />,
  BlogPosting: ({ s }) => <ArticleMock s={s} />,
  NewsArticle: ({ s }) => <ArticleMock s={s} />,
  Event: ({ s }) => <EventMock s={s} />,
  LocalBusiness: ({ s }) => <LocalBusinessMock s={s} />,
  BreadcrumbList: ({ s }) => <BreadcrumbMock s={s} />,
  Organization: ({ s }) => <OrganizationMock s={s} />,
};

const CHECKS: Record<string, (s: SerpSchema) => Check[]> = {
  Product: checksProduct,
  FAQPage: checksFaq,
  Recipe: checksRecipe,
  Article: checksArticle,
  BlogPosting: checksArticle,
  NewsArticle: checksArticle,
  Event: checksEvent,
  LocalBusiness: checksLocalBusiness,
  BreadcrumbList: checksBreadcrumb,
  Organization: checksOrganization,
};

// Common subtypes are previewed like their parent type.
const PARENT: Record<string, string> = Object.fromEntries([
  ...['Restaurant', 'Store', 'Dentist', 'MedicalBusiness', 'AutoRepair', 'Bakery', 'BarOrPub', 'CafeOrCoffeeShop', 'FoodEstablishment',
    'HealthAndBeautyBusiness', 'HomeAndConstructionBusiness', 'LegalService', 'LodgingBusiness', 'Hotel', 'ProfessionalService',
    'RealEstateAgent', 'SportsActivityLocation', 'AutomotiveBusiness', 'FinancialService', 'EntertainmentBusiness', 'ClothingStore',
    'ElectronicsStore', 'GroceryStore', 'HardwareStore', 'Pharmacy', 'Physician', 'Electrician', 'Plumber', 'HairSalon', 'DaySpa',
    'ExerciseGym', 'TravelAgency', 'ChildCare', 'EmploymentAgency', 'InsuranceAgency', 'AccountingService', 'Attorney', 'Notary']
    .map(t => [t, 'LocalBusiness']),
  ...['Corporation', 'NGO', 'EducationalOrganization', 'GovernmentOrganization', 'NewsMediaOrganization', 'OnlineStore', 'OnlineBusiness']
    .map(t => [t, 'Organization']),
  ...['ProductModel', 'IndividualProduct', 'ProductGroup'].map(t => [t, 'Product']),
  ...['MusicEvent', 'BusinessEvent', 'EducationEvent', 'SportsEvent', 'TheaterEvent', 'Festival', 'ComedyEvent', 'ExhibitionEvent', 'SocialEvent'].map(t => [t, 'Event']),
  ...['Report', 'TechArticle', 'ScholarlyArticle'].map(t => [t, 'Article']),
]);

/** Strip `https://schema.org/` or `schema:` prefixes and map subtypes to a supported parent. */
function normaliseType(t: unknown): string {
  if (typeof t !== 'string') return '';
  const bare = t.replace(/^https?:\/\/schema\.org\//, '').replace(/^schema:/, '');
  return MOCKS[bare] ? bare : PARENT[bare] ?? bare;
}

export const SUPPORTED_TYPES = Object.keys(MOCKS);

export function getPrimaryType(schema: SerpSchema): string {
  const t = schema && typeof schema === 'object' ? schema['@type'] : undefined;
  const types = (Array.isArray(t) ? t : t ? [t] : []).map(normaliseType);
  return types.find(t => MOCKS[t]) || types[0] || '';
}

export function isSupported(schema: SerpSchema): boolean {
  return !!MOCKS[getPrimaryType(schema)];
}

// ---------------------------------------------------------------------------
// Exported components
// ---------------------------------------------------------------------------

export function SerpMock({ schema }: { schema: SerpSchema }) {
  const type = getPrimaryType(schema);
  const Render = MOCKS[type];
  if (!Render) return (
    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#9ca3af', fontSize: 13 }}>
      No preview for <code style={{ fontFamily: 'monospace', background: '#f3f4f6', padding: '1px 4px', borderRadius: 3 }}>{type || 'unknown type'}</code>.
      <br />Supported: {SUPPORTED_TYPES.join(', ')} (and common subtypes).
    </div>
  );
  return <Render s={schema} />;
}

export function EligibilityList({ schema }: { schema: SerpSchema }) {
  const type = getPrimaryType(schema);
  const checker = CHECKS[type];
  if (!checker) return null;
  const checks = checker(schema);
  const passes = checks.filter(c => c.pass).length;
  const allPass = passes === checks.length;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Eligibility</span>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999,
          background: allPass ? '#dcfce7' : '#fef9c3',
          color: allPass ? '#15803d' : '#92400e',
        }}>
          {passes}/{checks.length} pass
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {checks.map((c, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12 }}>
            <span style={{ color: c.pass ? '#16a34a' : '#dc2626', fontWeight: 700, flexShrink: 0, marginTop: 1, fontSize: 11 }}>
              {c.pass ? '✓' : '✗'}
            </span>
            <span>
              <code style={{ fontFamily: 'monospace', fontSize: 11, background: '#f3f4f6', padding: '0 4px', borderRadius: 3 }}>{c.label}</code>
              {c.note && <span style={{ color: '#6b7280', marginLeft: 5 }}>— {c.note}</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// The resource articles. Each is an MDX page in src/pages/<slug>.mdx; dates come from its frontmatter.
// Used by the resources index, the sitemap and the "Related" links at the end of each article.

export interface ArticleMeta {
  slug: string;
  title: string;
  description: string;
  readTime: string;
  /** SVG path markup for the 24×24 icon */
  icon: string;
  /** The tool that fits the article best */
  tool?: { href: string; label: string };
}

export const ARTICLES: ArticleMeta[] = [
  {
    slug: 'schema-cheat-sheet',
    title: 'Schema.org Cheat Sheet: 25 Most-Used Types for SEO',
    description: "Required and recommended properties for the 25 most common schema types, each with a valid JSON-LD example you can copy straight away.",
    readTime: '12 min',
    icon: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    tool: { href: '/schema-generator/', label: 'Generate JSON-LD with the Schema Generator' },
  },
  {
    slug: 'how-google-uses-structured-data',
    title: 'How Google Search Uses Structured Data (Honestly)',
    description: "What structured data actually does for your Google rankings and what it doesn't. A calibrated look at eligibility, display, and the full verification flow.",
    readTime: '6 min',
    icon: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    tool: { href: '/rich-result-preview/', label: 'Preview your markup with the Rich Result Preview' },
  },
  {
    slug: 'ecommerce-structured-data',
    title: 'Structured Data for E-commerce: What You Need and Why',
    description: "How product schema markup helps e-commerce sites win rich results in Google Search, with real, validated JSON-LD examples.",
    readTime: '8 min',
    icon: '<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/>',
    tool: { href: '/schema-generator/', label: 'Generate Product JSON-LD with the Schema Generator' },
  },
  {
    slug: 'llms-and-structured-data',
    title: 'Do LLMs Actually Benefit from Structured Data?',
    description: "A calibrated answer: what's plausibly true, what's overstated, and the practical takeaway for AI-era SEO.",
    readTime: '5 min',
    icon: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h.01M15 9h.01M9 15h6"/><path d="M9 12h6"/>',
    tool: { href: '/rich-result-preview/', label: 'Check your markup with the Rich Result Preview' },
  },
];

export interface ArticleDates { publishedAt?: string; updatedAt?: string }

function iso(d: unknown): string | undefined {
  if (!d) return undefined;
  const date = d instanceof Date ? d : new Date(String(d));
  return isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

/** Frontmatter dates of every MDX page, keyed by slug. Do not call from ArticleLayout (circular import). */
export function mdxDates(): Record<string, ArticleDates> {
  const mods = import.meta.glob<{ frontmatter: Record<string, unknown> }>('../pages/*.mdx', { eager: true });
  const out: Record<string, ArticleDates> = {};
  for (const [path, mod] of Object.entries(mods)) {
    const slug = path.replace(/^.*\//, '').replace(/\.mdx$/, '');
    out[slug] = { publishedAt: iso(mod.frontmatter?.publishedAt), updatedAt: iso(mod.frontmatter?.updatedAt) };
  }
  return out;
}

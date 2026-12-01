import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/extension-meta';
import { ARTICLES, mdxDates } from '../lib/articles';

const dates = mdxDates();
const lastmodOf = (slug: string) => dates[slug]?.updatedAt ?? dates[slug]?.publishedAt;

const pages: { url: string; lastmod?: string }[] = [
  { url: '/' },
  { url: '/schema-generator/' },
  { url: '/rich-result-preview/' },
  { url: '/tools/' },
  { url: '/resources/' },
  ...ARTICLES.map(a => ({ url: `/${a.slug}/`, lastmod: lastmodOf(a.slug) })),
  { url: '/compare/' },
  { url: '/changelog/' },
  { url: '/privacy/', lastmod: lastmodOf('privacy') },
  { url: '/terms/', lastmod: lastmodOf('terms') },
];

export const GET: APIRoute = () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `  <url>
    <loc>${SITE_URL}${p.url}</loc>${p.lastmod ? `\n    <lastmod>${p.lastmod}</lastmod>` : ''}
  </url>`).join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};

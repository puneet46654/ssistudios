import type { MetadataRoute } from 'next';
import { SEO_TOOLS } from '@/lib/seoTools';
import { absoluteUrl } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: absoluteUrl('/'), lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/about'), lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    ...SEO_TOOLS.map((t) => ({
      url: absoluteUrl(`/${t.slug}`),
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: t.slug === 'pdf-converter' ? 0.9 : 0.7,
    })),
  ];
}

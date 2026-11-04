import { SITE, SITE_URL, absoluteUrl } from '@/lib/site';

/** Renders schema.org structured data. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

/** Brand entity: every spelling people search for, linked to the company's official properties. */
export const organizationLd = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'SS Innovations',
  alternateName: ['SSI', 'SSInnovations', 'SS Innovations International', 'Sudhir Srivastava Innovations', 'Sudhir Srivastava Innovations Pvt. Ltd.'],
  legalName: SITE.companyLegal,
  url: SITE.companyUrl,
  logo: absoluteUrl('/logos/ssilogo.png'),
  sameAs: [SITE.companyUrl, 'https://events.ssistudios.com'],
};

export const websiteLd = {
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: SITE.name,
  alternateName: ['SSIStudios', 'ssistudios', 'SSI Studios by SS Innovations', 'SS Innovations Studios', 'SSI Maya Studios'],
  url: SITE_URL,
  description: SITE.description,
  inLanguage: 'en',
  publisher: { '@id': `${SITE_URL}/#organization` },
};

export function faqLd(faqs: { q: string; a: string }[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  };
}

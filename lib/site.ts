// Public site identity + SEO configuration.

/** Canonical origin. Set SITE_URL (or NEXT_PUBLIC_SITE_URL) at deploy time, e.g. https://ssistudios.com */
export const SITE_URL = (
  process.env.SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'http://localhost:3000'
).replace(/\/+$/, '');

export const SITE = {
  name: 'SSI Studios',
  tagline: 'An SSI Maya application',
  company: 'SS Innovations',
  companyLegal: 'Sudhir Srivastava Innovations Pvt. Ltd.',
  companyUrl: 'https://ssinnovations.com',
  description:
    'SSI Studios by SS Innovations (SSI) — free online PDF converter and file tools. Compress, merge and split PDFs, convert JPG to PDF and PDF to JPG, compress images and videos. Fast, private, and it runs right in your browser.',
  keywords: [
    'SSI Studios',
    'SSI',
    'SS Innovations',
    'SSInnovations',
    'SSI Maya',
    'Sudhir Srivastava Innovations',
    'pdf converter',
    'free pdf converter',
    'online pdf converter',
    'compress pdf',
    'merge pdf',
    'split pdf',
    'pdf to jpg',
    'jpg to pdf',
    'image converter',
    'compress image',
    'video converter',
    'compress video',
    'mp4 converter',
  ],
} as const;

export const absoluteUrl = (path = '/') => `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;

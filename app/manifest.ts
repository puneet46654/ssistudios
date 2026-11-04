import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SSI Studios — by SS Innovations',
    short_name: 'SSI Studios',
    description: SITE.description,
    start_url: '/',
    display: 'standalone',
    background_color: '#F4F6F8',
    theme_color: '#283F8F',
    icons: [{ src: '/logos/ssilogo.png', sizes: 'any', type: 'image/png' }],
  };
}

import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
    // pdfjs-dist optionally requires the Node-only `canvas` package; it's never used in the browser.
    resolveAlias: { canvas: './lib/empty-module.js' },
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: { formats: ['image/avif', 'image/webp'] },
  // pdfjs/ffmpeg/sharp should not be bundled into server code
  serverExternalPackages: ['sharp'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
    serverActions: { bodySizeLimit: '20mb' },
  },
  headers: async () => [
    { source: '/:path*', headers: securityHeaders },
    // Cross-origin isolation enables multi-threaded ffmpeg.wasm (SharedArrayBuffer) on the converter only.
    {
      source: '/converter/:path*',
      headers: [
        { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    },
    {
      source: '/converter',
      headers: [
        { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    },
  ],
};

export default nextConfig;

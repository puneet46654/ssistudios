import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const isolationHeaders = [
  { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];
// Public SEO tool pages that embed the ffmpeg-based video/audio tools.
const ISOLATED_TOOL_PAGES = ['/compress-video', '/video-converter', '/extract-audio', '/video-to-gif', '/trim-video', '/audio-converter'];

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
    optimizePackageImports: ['lucide-react', '@headlessui/react'],
    // Re-opening a workspace page within 30 s is instant (served from the in-browser router cache).
    // Certificate edits call router.refresh(), which clears it, so numbers never go stale.
    staleTimes: { dynamic: 30 },
    serverActions: { bodySizeLimit: '20mb' },
  },
  headers: async () => [
    { source: '/:path*', headers: securityHeaders },
    // Cross-origin isolation enables multi-threaded ffmpeg.wasm (SharedArrayBuffer) on pages that run video/audio tools.
    ...['/converter', '/converter/:path*', ...ISOLATED_TOOL_PAGES].map((source) => ({ source, headers: isolationHeaders })),
  ],
};

export default nextConfig;

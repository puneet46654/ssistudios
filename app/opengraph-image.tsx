import { ImageResponse } from 'next/og';

export const alt = 'SSI Studios by SS Innovations — free PDF, image and video converter';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Social preview card shown when SSI Studios links are shared (Google, WhatsApp, LinkedIn, X…).
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          color: 'white',
          background: 'linear-gradient(135deg, #283F8F 0%, #23879A 60%, #34BD98 100%)',
        }}
      >
        <div style={{ fontSize: 30, opacity: 0.85, display: 'flex' }}>An SSI Maya application · SS Innovations</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -3 }}>SSI Studios</div>
          <div style={{ fontSize: 40, marginTop: 12, opacity: 0.92 }}>Free PDF, image &amp; video converter</div>
        </div>
        <div style={{ fontSize: 26, opacity: 0.8, display: 'flex' }}>Compress · Merge · Convert — private, in your browser</div>
      </div>
    ),
    size,
  );
}

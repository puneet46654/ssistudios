import type { Metadata } from 'next';
import QrCodeGenerator from '@/components/QrCode/QrCodeGenerator';

export const metadata: Metadata = {
  title: 'QR Code Generator',
  description: 'Paste any link and download a QR code as PNG or SVG. Free, runs in your browser.',
};

export default function Page() {
  return <QrCodeGenerator />;
}

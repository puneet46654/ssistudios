import { Suspense } from 'react';
import type { Metadata } from 'next';
import ConverterPage from '@/components/Converter/ConverterPage';

export const metadata: Metadata = {
  title: 'Converter',
  description: 'Convert images, video, audio and documents in your browser.',
};

export default function Page() {
  return (
    <Suspense>
      <ConverterPage />
    </Suspense>
  );
}

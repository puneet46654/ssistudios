import { NextResponse } from 'next/server';
import { getCertificateStats } from '@/components/Certificates/server';

export const dynamic = 'force-dynamic';

/** GET /api/analytics/stats — certificate totals and per-hospital breakdown. */
export async function GET() {
  try {
    return NextResponse.json(await getCertificateStats());
  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load statistics.' }, { status: 500 });
  }
}

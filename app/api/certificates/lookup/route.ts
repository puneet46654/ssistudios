import { NextRequest, NextResponse } from 'next/server';
import { findAllCertificates } from '@/components/Certificates/server';

export const dynamic = 'force-dynamic';

/** POST /api/certificates/lookup  { ids: string[] } — fetch specific records (bulk PDF / last-upload batch). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => typeof id === 'string').slice(0, 10000) : [];
    if (ids.length === 0) return NextResponse.json({ success: true, data: [] });
    const data = await findAllCertificates({ ids });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Certificates lookup error:', error);
    return NextResponse.json({ success: false, message: 'Could not load the requested certificates.' }, { status: 500 });
  }
}

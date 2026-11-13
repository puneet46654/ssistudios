import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getDuplicateGroups, ignoreDuplicateGroup } from '@/components/Certificates/server';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

/** GET /api/certificates/duplicates — groups of records sharing the same name and hospital. */
export async function GET() {
  try {
    return NextResponse.json({ success: true, groups: await getDuplicateGroups() });
  } catch (error) {
    console.error('Duplicates GET error:', error);
    return fail('Could not check for duplicates.', 500);
  }
}

/** POST /api/certificates/duplicates  { ids: string[] } — mark that exact group as "Not a duplicate". */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => typeof id === 'string') : [];
    const user = await getSession();
    await ignoreDuplicateGroup(ids, user?.username);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Duplicates POST error:', error);
    return fail(error instanceof Error ? error.message : 'Could not save.', 400);
  }
}

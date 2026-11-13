import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbconnect';
import Certificate from '@/models/Certificate';
import { findAllCertificates, findPossibleDuplicates, invalidateCertificates, listCertificates, serialize } from '@/components/Certificates/server';
import { isValidDoi, parseListParams } from '@/components/Certificates/types';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });
const possibleDuplicate = (matches: unknown[]) =>
  NextResponse.json(
    { success: false, code: 'POSSIBLE_DUPLICATE', message: 'This person already has a certificate at this hospital.', matches },
    { status: 409 },
  );

/** GET /api/certificates?page&limit&q&hospital&sort&dir  — or ?all=true&q&hospital for exports. */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    if (sp.get('all') === 'true') {
      const data = await findAllCertificates({ q: sp.get('q')?.trim() || '', hospital: sp.get('hospital')?.trim() || '' });
      return NextResponse.json({ success: true, data, total: data.length });
    }
    const params = parseListParams((k) => sp.get(k));
    const r = await listCertificates(params);
    return NextResponse.json({
      success: true,
      data: r.data,
      total: r.total,
      page: r.page,
      limit: params.limit,
      totalPages: r.totalPages,
      filters: { hospitals: r.hospitals },
    });
  } catch (error) {
    console.error('Certificates GET error:', error);
    return fail('Could not load certificates.', 500);
  }
}

/** POST /api/certificates — create one. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const input = {
      certificateNo: String(body?.certificateNo ?? '').trim(),
      name: String(body?.name ?? '').trim(),
      hospital: String(body?.hospital ?? '').trim(),
      doi: String(body?.doi ?? '').trim(),
    };
    if (!input.certificateNo || !input.name || !input.hospital || !input.doi) {
      return fail('Certificate No., name, hospital and date of issue are all required.', 400);
    }
    if (!isValidDoi(input.doi)) return fail('Date of issue must be a valid DD-MM-YYYY date.', 400);

    // Warn before creating a second record for the same person at the same hospital.
    if (body?.allowDuplicate !== true) {
      const matches = await findPossibleDuplicates(input.name, input.hospital);
      if (matches.length) return possibleDuplicate(matches);
    }

    await dbConnect();
    const doc = await Certificate.create(input);
    invalidateCertificates();
    return NextResponse.json({ success: true, data: serialize(doc.toObject()) }, { status: 201 });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return fail('A certificate with this number already exists.', 409);
    console.error('Certificates POST error:', error);
    return fail('Could not create the certificate.', 500);
  }
}

/** DELETE /api/certificates  { ids: string[] } — bulk delete. */
export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => typeof id === 'string' && isValidObjectId(id)) : [];
    if (ids.length === 0) return fail('No valid certificate ids supplied.', 400);
    await dbConnect();
    const r = await Certificate.deleteMany({ _id: { $in: ids } });
    invalidateCertificates();
    return NextResponse.json({ success: true, deleted: r.deletedCount ?? 0 });
  } catch (error) {
    console.error('Certificates bulk DELETE error:', error);
    return fail('Could not delete the selected certificates.', 500);
  }
}

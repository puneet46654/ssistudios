import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbconnect';
import Certificate from '@/models/Certificate';
import { findPossibleDuplicates, invalidateCertificates, serialize } from '@/components/Certificates/server';
import { duplicateKey, isValidDoi } from '@/components/Certificates/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };
const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

/** PUT /api/certificates/:id — update any of certificateNo, name, hospital, doi. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) return fail('Invalid certificate id.', 400);
    const body = await req.json().catch(() => null);

    const update: Record<string, string> = {};
    for (const key of ['certificateNo', 'name', 'hospital', 'doi'] as const) {
      if (body?.[key] === undefined) continue;
      const v = String(body[key]).trim();
      if (!v) return fail(`${key === 'doi' ? 'Date of issue' : key === 'certificateNo' ? 'Certificate No.' : key[0].toUpperCase() + key.slice(1)} cannot be empty.`, 400);
      update[key] = v;
    }
    if (update.doi && !isValidDoi(update.doi)) return fail('Date of issue must be a valid DD-MM-YYYY date.', 400);
    if (Object.keys(update).length === 0) return fail('Nothing to update.', 400);

    await dbConnect();

    // Warn if the edit renames this record into someone else's name + hospital.
    if (body?.allowDuplicate !== true && (update.name || update.hospital)) {
      const current = await Certificate.findById(id).select('name hospital').lean();
      if (!current) return fail('Certificate not found.', 404);
      const name = update.name ?? current.name;
      const hospital = update.hospital ?? current.hospital;
      if (duplicateKey(name, hospital) !== duplicateKey(current.name, current.hospital)) {
        const matches = await findPossibleDuplicates(name, hospital, id);
        if (matches.length) {
          return NextResponse.json(
            { success: false, code: 'POSSIBLE_DUPLICATE', message: 'This person already has a certificate at this hospital.', matches },
            { status: 409 },
          );
        }
      }
    }

    const doc = await Certificate.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
    if (!doc) return fail('Certificate not found.', 404);
    invalidateCertificates();
    return NextResponse.json({ success: true, data: serialize(doc) });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return fail('A certificate with this number already exists.', 409);
    console.error('Certificate PUT error:', error);
    return fail('Could not update the certificate.', 500);
  }
}

/** DELETE /api/certificates/:id */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) return fail('Invalid certificate id.', 400);
    await dbConnect();
    const doc = await Certificate.findByIdAndDelete(id).lean();
    if (!doc) return fail('Certificate not found.', 404);
    invalidateCertificates();
    return NextResponse.json({ success: true, message: 'Certificate deleted.' });
  } catch (error) {
    console.error('Certificate DELETE error:', error);
    return fail('Could not delete the certificate.', 500);
  }
}

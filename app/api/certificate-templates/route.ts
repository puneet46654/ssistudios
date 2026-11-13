import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbconnect';
import { getSession } from '@/lib/auth';
import CertificateTemplateSettings from '@/models/CertificateTemplateSettings';
import { isTemplateId, mergeSettings, sanitizeFields } from '@/components/Certificates/templates';
import { getTemplateSettings, invalidateTemplates } from '@/components/Certificates/server';

export const dynamic = 'force-dynamic';

const KEY = 'global';
const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

/** Uncached read, used right after a write so the response always reflects it. */
async function load() {
  await dbConnect();
  const doc = await CertificateTemplateSettings.findOne({ key: KEY }).lean();
  return mergeSettings(doc);
}

/** GET — built-in defaults merged with the team's saved overrides. */
export async function GET() {
  try {
    return NextResponse.json({ success: true, settings: await getTemplateSettings() });
  } catch (error) {
    console.error('Template settings GET error:', error);
    return fail('Could not load template settings.', 500);
  }
}

/**
 * PUT — body is either
 *   { template: 'training'|'proctorship', fields: TemplateField[], filenamePattern?: string }  (save a layout)
 *   { defaultTemplate: 'training'|'proctorship' }                                               (set default)
 * or both.
 */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return fail('Invalid request body.', 400);

    const $set: Record<string, unknown> = {};
    if (body.defaultTemplate !== undefined) {
      if (!isTemplateId(body.defaultTemplate)) return fail('Unknown default template.', 400);
      $set.defaultTemplate = body.defaultTemplate;
    }
    if (body.template !== undefined) {
      if (!isTemplateId(body.template)) return fail('Unknown template.', 400);
      const fields = sanitizeFields(body.fields);
      if (!fields) return fail('`fields` must be an array.', 400);
      const pattern = typeof body.filenamePattern === 'string' ? body.filenamePattern.trim().slice(0, 120) : '';
      $set[`overrides.${body.template}`] = { fields, ...(pattern ? { filenamePattern: pattern } : {}) };
    }
    if (Object.keys($set).length === 0) return fail('Nothing to save.', 400);

    const user = await getSession();
    if (user) $set.updatedBy = user.username;

    await dbConnect();
    await CertificateTemplateSettings.updateOne({ key: KEY }, { $set, $setOnInsert: { key: KEY } }, { upsert: true });
    invalidateTemplates();
    return NextResponse.json({ success: true, settings: await load() });
  } catch (error) {
    console.error('Template settings PUT error:', error);
    return fail('Could not save template settings.', 500);
  }
}

/** DELETE ?template=<id> — reset that template to the built-in layout. */
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('template');
    if (!isTemplateId(id)) return fail('Unknown template.', 400);
    const user = await getSession();
    await dbConnect();
    await CertificateTemplateSettings.updateOne(
      { key: KEY },
      { $unset: { [`overrides.${id}`]: '' }, ...(user ? { $set: { updatedBy: user.username } } : {}) },
    );
    invalidateTemplates();
    return NextResponse.json({ success: true, settings: await load() });
  } catch (error) {
    console.error('Template settings DELETE error:', error);
    return fail('Could not reset the template.', 500);
  }
}

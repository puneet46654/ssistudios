import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import dbConnect from '@/lib/dbconnect';
import Certificate from '@/models/Certificate';
import { isValidDoi, normalizeDoi } from '@/components/Certificates/types';
import { countPossibleDuplicates, invalidateCertificates } from '@/components/Certificates/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_ROWS = 10000;

type Field = 'certificateNo' | 'name' | 'hospital' | 'doi';

// Accepted header spellings (compared lower-case with punctuation/spaces removed).
const HEADER_ALIASES: Record<Field, string[]> = {
  certificateNo: ['certificateno', 'certificatenumber', 'certno', 'certificateid', 'certificate'],
  name: ['name', 'fullname', 'recipient', 'recipientname', 'doctorname'],
  hospital: ['hospital', 'hospitalname', 'institution', 'organisation', 'organization'],
  doi: ['doi', 'dateofissue', 'issuedate', 'date', 'issuedon'],
};
const LABELS: Record<Field, string> = { certificateNo: 'Certificate No.', name: 'Name', hospital: 'Hospital', doi: 'DOI' };

const normHeader = (h: unknown) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pad = (n: number) => String(n).padStart(2, '0');

/** Accepts Excel serials, Date objects, DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, D-M-YY, YYYY-MM-DD. Returns DD-MM-YYYY or null. */
function toDoi(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    const d = XLSX.SSF.parse_date_code(raw);
    return d && d.y > 1900 ? `${pad(d.d)}-${pad(d.m)}-${d.y}` : null;
  }
  if (raw instanceof Date && !isNaN(raw.getTime())) return `${pad(raw.getDate())}-${pad(raw.getMonth() + 1)}-${raw.getFullYear()}`;
  // Strings: D/M/Y variants; unambiguous US M/D/Y (e.g. 7/20/2026) is swapped automatically.
  return normalizeDoi(String(raw)) || null;
}

const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return fail('No file uploaded.', 400);
    if (file.size > MAX_FILE_SIZE) return fail('File is larger than 10 MB.', 413);
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return fail('Upload an .xlsx, .xls or .csv file.', 400);

    const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) return fail('The workbook has no sheets.', 400);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, blankrows: false });
    if (rows.length < 2) return fail('The sheet is empty or only has a header row.', 400);
    if (rows.length - 1 > MAX_ROWS) return fail(`Too many rows (max ${MAX_ROWS.toLocaleString()} per upload).`, 400);

    // Map columns
    const headers = (rows[0] as unknown[]).map(normHeader);
    const col = {} as Record<Field, number>;
    const missing: string[] = [];
    (Object.keys(HEADER_ALIASES) as Field[]).forEach((f) => {
      const idx = headers.findIndex((h) => HEADER_ALIASES[f].includes(h));
      if (idx === -1) missing.push(LABELS[f]);
      else col[f] = idx;
    });
    if (missing.length) {
      return fail(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Expected headers: Certificate No., Name, Hospital, DOI.`, 400);
    }

    // Validate rows
    const errors: string[] = [];
    const seen = new Set<string>();
    const valid: { certificateNo: string; name: string; hospital: string; doi: string }[] = [];
    let duplicates = 0;
    const dataRows = rows.slice(1);

    dataRows.forEach((r, i) => {
      const row = r as unknown[];
      const line = i + 2;
      const cell = (f: Field) => String(row[col[f]] ?? '').trim();
      const certificateNo = cell('certificateNo');
      const name = cell('name');
      const hospital = cell('hospital');
      if (!certificateNo && !name && !hospital) return; // blank line
      const doi = toDoi(row[col.doi]);
      const problems: string[] = [];
      if (!certificateNo) problems.push('certificate no. missing');
      if (!name) problems.push('name missing');
      if (!hospital) problems.push('hospital missing');
      if (!doi || !isValidDoi(doi)) problems.push(`invalid date "${String(row[col.doi] ?? '')}"`);
      if (problems.length) {
        errors.push(`Row ${line}: ${problems.join(', ')}`);
        return;
      }
      const key = certificateNo.toLowerCase();
      if (seen.has(key)) {
        duplicates++;
        errors.push(`Row ${line}: certificate no. ${certificateNo} repeated in file`);
        return;
      }
      seen.add(key);
      valid.push({ certificateNo, name, hospital, doi: doi! });
    });

    const invalid = errors.length - duplicates;

    if (valid.length === 0) {
      // 200 so the client can show the per-row problems.
      return NextResponse.json({
        success: true,
        message: 'No valid rows found in the file.',
        ids: [],
        summary: { totalRows: dataRows.length, inserted: 0, duplicates, invalid, errors: errors.slice(0, 50) },
      });
    }

    await dbConnect();

    // Skip certificate numbers that already exist.
    const existing = await Certificate.find({ certificateNo: { $in: valid.map((v) => v.certificateNo) } })
      .select('certificateNo')
      .lean<{ certificateNo: string }[]>();
    const existingSet = new Set(existing.map((e) => e.certificateNo));
    const toInsert = valid.filter((v) => {
      if (existingSet.has(v.certificateNo)) {
        duplicates++;
        if (errors.length < 200) errors.push(`Certificate no. ${v.certificateNo} already exists`);
        return false;
      }
      return true;
    });

    // Rows that look like a second certificate for someone already on record (same name + hospital). They are still
    // added (it may be a different certificate type), and the Certificates page lists them under Possible duplicates.
    const possibleDuplicates = toInsert.length ? await countPossibleDuplicates(toInsert).catch(() => 0) : 0;

    let ids: string[] = [];
    if (toInsert.length) {
      try {
        const docs = await Certificate.insertMany(toInsert, { ordered: false });
        ids = docs.map((d) => String(d._id));
      } catch (e) {
        // Race with a concurrent insert: keep what went in.
        const err = e as { insertedDocs?: { _id: unknown }[]; writeErrors?: unknown[] };
        if (!err.writeErrors) throw e;
        ids = (err.insertedDocs ?? []).map((d) => String(d._id));
        duplicates += toInsert.length - ids.length;
      }
    }

    if (ids.length) invalidateCertificates();
    const skipped = dataRows.length - ids.length;
    const message =
      ids.length > 0
        ? `${ids.length} certificate${ids.length === 1 ? '' : 's'} added${skipped ? `, ${skipped} row${skipped === 1 ? '' : 's'} skipped` : ''}.`
        : 'Nothing new to add — every certificate number already exists.';

    return NextResponse.json({
      success: true,
      message,
      ids,
      summary: { totalRows: dataRows.length, inserted: ids.length, duplicates, invalid, possibleDuplicates, errors: errors.slice(0, 50) },
    });
  } catch (error) {
    console.error('Upload error:', error);
    return fail(`Upload failed: ${error instanceof Error ? error.message : 'unknown error'}`, 500);
  }
}

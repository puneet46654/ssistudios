// Server-only data access for certificates, shared by app/certificates/page.tsx and the API routes.
import { isValidObjectId, type FilterQuery } from 'mongoose';
import { revalidateTag, unstable_cache } from 'next/cache';
import dbConnect from '@/lib/dbconnect';
import CertificateModel, { type ICertificateDocument } from '@/models/Certificate';
import { duplicateKey, duplicateSignature, type Certificate, type CertificateStats, type DuplicateGroup, type ListParams, type ListResult } from './types';
import DuplicateIgnore from '@/models/DuplicateIgnore';
import CertificateTemplateSettings from '@/models/CertificateTemplateSettings';
import { mergeSettings, type TemplateSettings } from './templates';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const DOCTOR_RE = /^dr\.?\s/i;

interface LeanCert {
  _id: unknown;
  certificateNo?: string;
  name?: string;
  hospital?: string;
  doi?: string;
  createdAt?: Date | string;
}

export function serialize(c: LeanCert): Certificate {
  return {
    _id: String(c._id),
    certificateNo: c.certificateNo ?? '',
    name: c.name ?? '',
    hospital: c.hospital ?? '',
    doi: c.doi ?? '',
    createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : undefined,
  };
}

export function buildFilter(q: string, hospital: string, ids?: string[]): FilterQuery<ICertificateDocument> {
  const filter: FilterQuery<ICertificateDocument> = {};
  if (ids) {
    filter._id = { $in: ids.filter((id) => isValidObjectId(id)) };
    return filter;
  }
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ certificateNo: re }, { name: re }, { hospital: re }, { doi: re }];
  }
  if (hospital) filter.hospital = hospital;
  return filter;
}

async function connect() {
  const conn = await dbConnect();
  if (!conn) throw new Error('Database connection is not configured.');
}

/**
 * Aggregate reads (stats, hospital list, recent records) are cached across requests and
 * server instances under this tag. Every write calls `invalidateCertificates()`, so the
 * cache never serves stale data after an add, edit, delete or upload.
 */
export const CERTIFICATES_TAG = 'certificates';
const CACHE_OPTS = { tags: [CERTIFICATES_TAG], revalidate: 3600 };

/** Call after any certificate write (create, update, delete, upload). */
export function invalidateCertificates() {
  revalidateTag(CERTIFICATES_TAG, { expire: 0 });
}

const hospitals = unstable_cache(
  async (): Promise<string[]> => {
    await connect();
    const list = (await CertificateModel.distinct('hospital')) as string[];
    return list.filter(Boolean).sort((a, b) => a.localeCompare(b));
  },
  ['cert-hospitals'],
  CACHE_OPTS,
);

export async function listCertificates(params: ListParams): Promise<ListResult> {
  await connect();
  const filter = buildFilter(params.q, params.hospital);
  const sort: Record<string, 1 | -1> = { [params.sort]: params.dir === 'asc' ? 1 : -1 };
  if (params.sort !== 'createdAt') sort.createdAt = -1;
  sort._id = -1;

  const findPage = (p: number) =>
    CertificateModel.find(filter)
      .sort(sort)
      .skip((p - 1) * params.limit)
      .limit(params.limit)
      .lean<LeanCert[]>();

  // Count, page and hospital list in one parallel round trip (instead of count first, then the rest).
  const [total, firstDocs, hospitalList] = await Promise.all([
    CertificateModel.countDocuments(filter),
    findPage(params.page),
    hospitals(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / params.limit));
  const page = Math.min(params.page, totalPages);
  // Rare: the requested page no longer exists (e.g. after deletes), so fetch the last real page.
  const docs = page === params.page ? firstDocs : await findPage(page);

  return { data: docs.map(serialize), total, page, totalPages, hospitals: hospitalList };
}

/** Unpaginated fetch for exports and bulk PDF generation. */
export async function findAllCertificates(opts: { q?: string; hospital?: string; ids?: string[] }): Promise<Certificate[]> {
  await connect();
  const docs = await CertificateModel.find(buildFilter(opts.q ?? '', opts.hospital ?? '', opts.ids))
    .sort({ createdAt: -1, _id: -1 })
    .lean<LeanCert[]>();
  return docs.map(serialize);
}

export const getCertificateStats = unstable_cache(loadCertificateStats, ['cert-stats'], CACHE_OPTS);

/** The newest records, for the dashboard. */
export const getRecentCertificates = unstable_cache(
  async (limit: number): Promise<Certificate[]> => {
    await connect();
    const docs = await CertificateModel.find({}).sort({ createdAt: -1, _id: -1 }).limit(limit).lean<LeanCert[]>();
    return docs.map(serialize);
  },
  ['cert-recent'],
  CACHE_OPTS,
);

async function loadCertificateStats(): Promise<CertificateStats> {
  await connect();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [totalRecords, doctorsCount, last30Days, byHospital] = await Promise.all([
    CertificateModel.countDocuments({}),
    CertificateModel.countDocuments({ name: { $regex: DOCTOR_RE } }),
    CertificateModel.countDocuments({ createdAt: { $gte: since } }),
    CertificateModel.aggregate<{ _id: string; count: number }>([
      { $match: { hospital: { $nin: [null, ''] } } },
      { $group: { _id: '$hospital', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);
  return {
    totalRecords,
    doctorsCount,
    staffCount: totalRecords - doctorsCount,
    hospitalCount: byHospital.length,
    last30Days,
    byHospital: byHospital.map((h) => ({ hospital: h._id, count: h.count })),
  };
}

// ---------- certificate template layouts ----------

export const TEMPLATES_TAG = 'certificate-templates';

/** Built-in layouts merged with the team's saved overrides (cached; invalidated on save/reset). */
export const getTemplateSettings = unstable_cache(
  async (): Promise<TemplateSettings> => {
    await connect();
    const doc = await CertificateTemplateSettings.findOne({ key: 'global' }).lean();
    return mergeSettings(doc);
  },
  ['cert-template-settings'],
  { tags: [TEMPLATES_TAG], revalidate: 3600 },
);

export function invalidateTemplates() {
  revalidateTag(TEMPLATES_TAG, { expire: 0 });
}

// ---------- duplicates (same name + same hospital) ----------

export const DUPLICATE_IGNORES_TAG = 'duplicate-ignores';

/** Every record's id, name and hospital (small: used only for duplicate matching). */
const allForMatching = unstable_cache(
  async (): Promise<Certificate[]> => {
    await connect();
    const docs = await CertificateModel.find({}).sort({ createdAt: 1, _id: 1 }).lean<LeanCert[]>();
    return docs.map(serialize);
  },
  ['cert-all-for-matching'],
  CACHE_OPTS,
);

/** Groups of 2+ records with the same name and hospital, minus groups marked "Not a duplicate". Newest activity first. */
export const getDuplicateGroups = unstable_cache(
  async (): Promise<DuplicateGroup[]> => {
    const [all, ignored] = await Promise.all([
      allForMatching(),
      connect().then(() => DuplicateIgnore.find({}).select('signature').lean<{ signature: string }[]>()),
    ]);
    const skip = new Set(ignored.map((i) => i.signature));
    const byKey = new Map<string, Certificate[]>();
    for (const c of all) {
      const k = duplicateKey(c.name, c.hospital);
      const list = byKey.get(k);
      if (list) list.push(c);
      else byKey.set(k, [c]);
    }
    const groups: DuplicateGroup[] = [];
    for (const [key, records] of byKey) {
      if (records.length < 2 || skip.has(duplicateSignature(records.map((r) => r._id)))) continue;
      groups.push({
        key,
        name: records[records.length - 1].name,
        hospital: records[records.length - 1].hospital,
        records,
        sameDate: records.every((r) => r.doi === records[0].doi),
      });
    }
    const newest = (g: DuplicateGroup) => g.records[g.records.length - 1].createdAt ?? '';
    return groups.sort((a, b) => newest(b).localeCompare(newest(a)));
  },
  ['cert-duplicate-groups'],
  { tags: [CERTIFICATES_TAG, DUPLICATE_IGNORES_TAG], revalidate: 3600 },
);

/** Existing records with the same name and hospital (optionally excluding the record being edited). */
export async function findPossibleDuplicates(name: string, hospital: string, excludeId?: string): Promise<Certificate[]> {
  const key = duplicateKey(name, hospital);
  return (await allForMatching()).filter((c) => c._id !== excludeId && duplicateKey(c.name, c.hospital) === key);
}

/** Mark one exact group of records as reviewed: not duplicates. */
export async function ignoreDuplicateGroup(ids: string[], by?: string): Promise<void> {
  const valid = ids.filter((id) => isValidObjectId(id));
  if (valid.length < 2) throw new Error('A duplicate group needs at least two records.');
  await connect();
  const records = await CertificateModel.find({ _id: { $in: valid } }).select('name hospital').lean<LeanCert[]>();
  if (records.length !== valid.length) throw new Error('Some of these records no longer exist. Refresh and try again.');
  const key = duplicateKey(records[0].name ?? '', records[0].hospital ?? '');
  const signature = duplicateSignature(valid);
  await DuplicateIgnore.updateOne({ signature }, { $setOnInsert: { signature, key, by } }, { upsert: true });
  revalidateTag(DUPLICATE_IGNORES_TAG, { expire: 0 });
}

/** How many of `rows` share a name + hospital with an existing record or with another row in the same batch. */
export async function countPossibleDuplicates(rows: { name: string; hospital: string }[]): Promise<number> {
  const existing = new Set((await allForMatching()).map((c) => duplicateKey(c.name, c.hospital)));
  const seen = new Map<string, number>();
  for (const r of rows) {
    const k = duplicateKey(r.name, r.hospital);
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  return rows.filter((r) => {
    const k = duplicateKey(r.name, r.hospital);
    return existing.has(k) || (seen.get(k) ?? 0) > 1;
  }).length;
}

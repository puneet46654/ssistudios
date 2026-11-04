// Server-only data access for certificates, shared by app/certificates/page.tsx and the API routes.
import { isValidObjectId, type FilterQuery } from 'mongoose';
import dbConnect from '@/lib/dbconnect';
import CertificateModel, { type ICertificateDocument } from '@/models/Certificate';
import type { Certificate, CertificateStats, ListParams, ListResult } from './types';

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

async function hospitals(): Promise<string[]> {
  const list = (await CertificateModel.distinct('hospital')) as string[];
  return list.filter(Boolean).sort((a, b) => a.localeCompare(b));
}

export async function listCertificates(params: ListParams): Promise<ListResult> {
  await connect();
  const filter = buildFilter(params.q, params.hospital);
  const sort: Record<string, 1 | -1> = { [params.sort]: params.dir === 'asc' ? 1 : -1 };
  if (params.sort !== 'createdAt') sort.createdAt = -1;
  sort._id = -1;

  const total = await CertificateModel.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / params.limit));
  const page = Math.min(params.page, totalPages);

  const [docs, hospitalList] = await Promise.all([
    CertificateModel.find(filter)
      .sort(sort)
      .skip((page - 1) * params.limit)
      .limit(params.limit)
      .lean<LeanCert[]>(),
    hospitals(),
  ]);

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

export async function getCertificateStats(): Promise<CertificateStats> {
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

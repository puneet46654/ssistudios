// Shared types, constants and pure helpers for the Certificates feature.
// Safe to import from both server and client code.

export interface Certificate {
  _id: string;
  certificateNo: string;
  name: string;
  hospital: string;
  /** Date of issue, stored as DD-MM-YYYY */
  doi: string;
  createdAt?: string;
}

export type CertificateInput = Omit<Certificate, '_id' | 'createdAt'>;

export type SortKey = 'createdAt' | 'certificateNo' | 'name' | 'hospital';
export type SortDir = 'asc' | 'desc';

export interface ListParams {
  page: number;
  limit: number;
  q: string;
  hospital: string;
  sort: SortKey;
  dir: SortDir;
}

export interface ListResult {
  data: Certificate[];
  total: number;
  page: number;
  totalPages: number;
  hospitals: string[];
}

export interface CertificateStats {
  totalRecords: number;
  doctorsCount: number;
  staffCount: number;
  hospitalCount: number;
  last30Days: number;
  byHospital: { hospital: string; count: number }[];
}

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_LIMIT = 10;
export const SORT_KEYS: SortKey[] = ['createdAt', 'certificateNo', 'name', 'hospital'];

export const DEFAULT_PARAMS: ListParams = {
  page: 1,
  limit: DEFAULT_LIMIT,
  q: '',
  hospital: '',
  sort: 'createdAt',
  dir: 'desc',
};

// ---------- Dates ----------

const DOI_RE = /^\d{2}-\d{2}-\d{4}$/;

export const isValidDoi = (doi: string) => {
  if (!DOI_RE.test(doi)) return false;
  const [d, m, y] = doi.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

/** DD-MM-YYYY -> YYYY-MM-DD (for <input type="date">) */
export const doiToInput = (doi: string) => {
  const n = normalizeDoi(doi);
  if (!n) return '';
  const [d, m, y] = n.split('-');
  return `${y}-${m}-${d}`;
};

/** YYYY-MM-DD -> DD-MM-YYYY */
export const inputToDoi = (value: string) => {
  const parts = value.split('-');
  if (parts.length !== 3) return '';
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
};

export const todayDoi = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;
};

// ---------- Misc ----------


/** Capitalise the first letter of each word without lowering acronyms (SSI stays SSI). */
export const titleCase = (s: string) => s.replace(/(^|[\s.,()-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

export const safeFilename = (s: string | undefined | null, fallback = 'certificate') =>
  (s || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || fallback;

export const fmtNumber = (n: number) => new Intl.NumberFormat('en-IN').format(n);

/** Parse URLSearchParams-like input into ListParams, clamping everything. */
export function parseListParams(get: (key: string) => string | null | undefined): ListParams {
  const num = (v: string | null | undefined, def: number) => {
    const n = parseInt(v || '', 10);
    return Number.isFinite(n) && n > 0 ? n : def;
  };
  const sort = get('sort') as SortKey;
  return {
    page: num(get('page'), 1),
    limit: Math.min(500, num(get('limit'), DEFAULT_LIMIT)),
    q: (get('q') || '').trim().slice(0, 200),
    hospital: (get('hospital') || '').trim(),
    sort: SORT_KEYS.includes(sort) ? sort : 'createdAt',
    dir: get('dir') === 'asc' ? 'asc' : 'desc',
  };
}

/**
 * Best-effort DD-MM-YYYY from loose input (D/M/YYYY, D.M.YY, YYYY-MM-DD, ...).
 * When the middle number can't be a month but the first can (e.g. US "7/20/2026"), day and month are swapped.
 * Returns '' when no valid date can be derived.
 */
export function normalizeDoi(raw: string): string {
  const s = (raw || '').replace(/[​-‍﻿]/g, '').trim();
  const pad = (n: number) => String(n).padStart(2, '0');
  let d: number, m: number, y: number;
  let match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) [y, m, d] = [+match[1], +match[2], +match[3]];
  else {
    match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
    if (!match) return '';
    [d, m, y] = [+match[1], +match[2], match[3].length === 2 ? 2000 + +match[3] : +match[3]];
    if (m > 12 && d <= 12) [d, m] = [m, d];
  }
  const out = `${pad(d)}-${pad(m)}-${y}`;
  return isValidDoi(out) ? out : '';
}

// ---------- Duplicates ----------

/** Same person + same hospital, ignoring case, punctuation, extra spaces and a leading "Dr". */
export function duplicateKey(name: string, hospital: string): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return `${norm(name).replace(/^dr\s+/, '')}|${norm(hospital)}`;
}

/** Identifies one exact set of records; a group marked "not a duplicate" reappears if a new record joins it. */
export function duplicateSignature(ids: string[]): string {
  return [...ids].sort().join(',');
}

export interface DuplicateGroup {
  key: string;
  name: string;
  hospital: string;
  /** Oldest first. */
  records: Certificate[];
  /** True when every record has the same date of issue (a strong sign of a double entry). */
  sameDate: boolean;
}

// Browser-side wrappers around the certificate API routes.
import type { Certificate, CertificateInput, CertificateStats, DuplicateGroup, ListParams, ListResult } from './types';
import type { TemplateField, TemplateId, TemplateSettings } from './templates';

/** Thrown when saving would create a second record for the same name + hospital. */
export class PossibleDuplicateError extends Error {
  constructor(
    message: string,
    public matches: Certificate[],
  ) {
    super(message);
    this.name = 'PossibleDuplicateError';
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Network error. Check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (body?.code === 'POSSIBLE_DUPLICATE') {
    throw new PossibleDuplicateError(body.message || 'Possible duplicate.', Array.isArray(body.matches) ? body.matches : []);
  }
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || body?.error || `Request failed (${res.status})`);
  }
  return body as T;
}

export function listParamsToQuery(p: Partial<ListParams>) {
  const qs = new URLSearchParams();
  if (p.page && p.page > 1) qs.set('page', String(p.page));
  if (p.limit) qs.set('limit', String(p.limit));
  if (p.q) qs.set('q', p.q);
  if (p.hospital) qs.set('hospital', p.hospital);
  if (p.sort && p.sort !== 'createdAt') qs.set('sort', p.sort);
  if (p.dir && (p.dir !== 'desc' || (p.sort && p.sort !== 'createdAt'))) qs.set('dir', p.dir);
  return qs;
}

export async function fetchCertificates(p: ListParams, signal?: AbortSignal): Promise<ListResult> {
  const r = await request<{ data: Certificate[]; total: number; page: number; totalPages: number; filters: { hospitals: string[] } }>(
    `/api/certificates?${listParamsToQuery(p)}`,
    { signal, cache: 'no-store' },
  );
  return { data: r.data, total: r.total, page: r.page, totalPages: r.totalPages, hospitals: r.filters.hospitals };
}

/** Every record matching a search/filter, or a specific set of ids. Unpaginated. */
export async function fetchAllCertificates(opts: { q?: string; hospital?: string; ids?: string[] }): Promise<Certificate[]> {
  if (opts.ids) {
    // POST keeps large id lists out of the URL.
    const r = await request<{ data: Certificate[] }>('/api/certificates/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: opts.ids }),
    });
    return r.data;
  }
  const qs = new URLSearchParams({ all: 'true' });
  if (opts.q) qs.set('q', opts.q);
  if (opts.hospital) qs.set('hospital', opts.hospital);
  const r = await request<{ data: Certificate[] }>(`/api/certificates?${qs}`, { cache: 'no-store' });
  return r.data;
}

/** Throws PossibleDuplicateError unless `allowDuplicate` is set. */
export async function createCertificate(input: CertificateInput, opts: { allowDuplicate?: boolean } = {}): Promise<Certificate> {
  const r = await request<{ data: Certificate }>('/api/certificates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, allowDuplicate: !!opts.allowDuplicate }),
  });
  return r.data;
}

export async function updateCertificate(id: string, input: Partial<CertificateInput>, opts: { allowDuplicate?: boolean } = {}): Promise<Certificate> {
  const r = await request<{ data: Certificate }>(`/api/certificates/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, allowDuplicate: !!opts.allowDuplicate }),
  });
  return r.data;
}

export async function deleteCertificates(ids: string[]): Promise<number> {
  if (ids.length === 1) {
    await request(`/api/certificates/${ids[0]}`, { method: 'DELETE' });
    return 1;
  }
  const r = await request<{ deleted: number }>('/api/certificates', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  return r.deleted;
}

export interface UploadResult {
  message: string;
  ids: string[];
  summary: { totalRows: number; inserted: number; duplicates: number; invalid: number; possibleDuplicates?: number; errors: string[] };
}

export function uploadExcel(file: File): Promise<UploadResult> {
  const fd = new FormData();
  fd.append('file', file);
  return request<UploadResult>('/api/upload', { method: 'POST', body: fd });
}

export async function fetchStats(signal?: AbortSignal): Promise<CertificateStats> {
  return request<CertificateStats>('/api/analytics/stats', { signal, cache: 'no-store' });
}

// ---------- Duplicates ----------

export async function fetchDuplicates(signal?: AbortSignal): Promise<DuplicateGroup[]> {
  const r = await request<{ groups: DuplicateGroup[] }>('/api/certificates/duplicates', { signal, cache: 'no-store' });
  return r.groups;
}

/** Mark this exact group of records as reviewed: not duplicates. */
export async function markNotDuplicate(ids: string[]): Promise<void> {
  await request('/api/certificates/duplicates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
}

// ---------- Template settings ----------

export async function fetchTemplateSettings(): Promise<TemplateSettings> {
  const r = await request<{ settings: TemplateSettings }>('/api/certificate-templates', { cache: 'no-store' });
  return r.settings;
}

export async function saveTemplateSettings(body: {
  template?: TemplateId;
  fields?: TemplateField[];
  filenamePattern?: string;
  defaultTemplate?: TemplateId;
}): Promise<TemplateSettings> {
  const r = await request<{ settings: TemplateSettings }>('/api/certificate-templates', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.settings;
}

export async function resetTemplate(template: TemplateId): Promise<TemplateSettings> {
  const r = await request<{ settings: TemplateSettings }>(`/api/certificate-templates?template=${template}`, { method: 'DELETE' });
  return r.settings;
}

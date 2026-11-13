'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import {
  AlertTriangle,
  Award,
  Building2,
  CalendarPlus,
  ChevronDown,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Inbox,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Settings2,
  Stethoscope,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, StatCard } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, PageHeader } from '@/components/ui/misc';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { deleteCertificates, fetchAllCertificates, fetchCertificates, fetchDuplicates, fetchStats, listParamsToQuery } from './api';
import CertificateTable from './CertificateTable';
import CertificateFormDialog from './CertificateFormDialog';
import GenerateDialog from './GenerateDialog';
import HospitalBreakdown from './HospitalBreakdown';
// Heavy, rarely-used surfaces load on demand (first open), keeping the page fast.
const TemplateEditor = dynamic(() => import('./TemplateEditor'), { ssr: false });
const UploadDialog = dynamic(() => import('./UploadDialog'), { ssr: false });
const QuickCertificateDialog = dynamic(() => import('./QuickCertificateDialog'), { ssr: false });
const DuplicatesDialog = dynamic(() => import('./DuplicatesDialog'), { ssr: false });
import { TemplatesProvider, useTemplates } from './TemplatesContext';
import type { TemplateSettings } from './templates';
import { DEFAULT_LIMIT, fmtNumber, type Certificate, type CertificateStats, type DuplicateGroup, type ListParams, type ListResult, type SortKey } from './types';

const BATCH_KEY = 'cert_db_new_batch';

interface Props {
  initialParams: ListParams;
  initial: ListResult | null;
  initialError: string | null;
  initialStats?: CertificateStats | null;
  initialDuplicates?: DuplicateGroup[] | null;
  initialTemplates?: TemplateSettings | null;
}

export default function CertificatesClient({ initialTemplates, ...props }: Props) {
  return (
    <TemplatesProvider initialSettings={initialTemplates ?? null}>
      <Certificates {...props} />
    </TemplatesProvider>
  );
}

interface GenerateJob {
  title: string;
  description?: string;
  count: number;
  load: () => Promise<Certificate[]>;
  onDone?: () => void;
}

function Certificates({ initialParams, initial, initialError, initialStats, initialDuplicates }: Omit<Props, 'initialTemplates'>) {
  const { download, settings } = useTemplates();

  // ---------- list state ----------
  const [params, setParams] = useState<ListParams>(initialParams);
  const [searchInput, setSearchInput] = useState(initialParams.q);
  const [data, setData] = useState<ListResult>(initial ?? { data: [], total: 0, page: 1, totalPages: 1, hospitals: [] });
  const [loading, setLoading] = useState(!initial && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [reloadKey, setReloadKey] = useState(0);
  const skipFirst = useRef(!!initial);

  // ---------- stats ----------
  const [stats, setStats] = useState<CertificateStats | null>(initialStats ?? null);
  const [statsLoading, setStatsLoading] = useState(!initialStats);
  const skipFirstStats = useRef(!!initialStats);

  // ---------- possible duplicates (same name + hospital) ----------
  const [dupGroups, setDupGroups] = useState<DuplicateGroup[]>(initialDuplicates ?? []);
  const [dupOpen, setDupOpen] = useState(false);
  // Reopen the review list after editing or deleting a record from it.
  const [returnToDup, setReturnToDup] = useState(false);
  const skipFirstDup = useRef(!!initialDuplicates);

  const backToDuplicates = () => {
    if (!returnToDup) return;
    setReturnToDup(false);
    setDupOpen(true);
  };

  // ---------- selection & last upload batch ----------
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchIds, setBatchIds] = useState<string[]>([]);

  // ---------- dialogs ----------
  const [formState, setFormState] = useState<{ open: boolean; cert: Certificate | null }>({ open: false, cert: null });
  const [toDelete, setToDelete] = useState<{ ids: string[]; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [job, setJob] = useState<GenerateJob | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  // Mount lazily: once opened, keep mounted so state and close animations persist.
  const [used, setUsed] = useState({ upload: false, editor: false, quick: false });
  if ((uploadOpen && !used.upload) || (editorOpen && !used.editor) || (quickOpen && !used.quick)) {
    setUsed({ upload: used.upload || uploadOpen, editor: used.editor || editorOpen, quick: used.quick || quickOpen });
  }
  const [exporting, setExporting] = useState(false);

  const router = useRouter();
  // After any change: refetch this page's data and drop cached copies of other pages (e.g. dashboard counts).
  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
    router.refresh();
  }, [router]);

  // Debounced search -> params
  useEffect(() => {
    const t = setTimeout(() => {
      const q = searchInput.trim();
      setParams((p) => (p.q === q ? p : { ...p, q, page: 1 }));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Dashboard link: /certificates?review=duplicates opens the review list.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('review') === 'duplicates') setDupOpen(true);
  }, []);
  // (Must run before the URL sync below, which drops unknown query params.)

  // Keep the URL in sync (no server round-trip).
  useEffect(() => {
    const qs = listParamsToQuery(params);
    if (params.limit === DEFAULT_LIMIT) qs.delete('limit');
    const url = `${window.location.pathname}${qs.size ? `?${qs}` : ''}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, '', url);
  }, [params]);

  // Fetch list
  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    fetchCertificates(params, ac.signal)
      .then((r) => {
        setData(r);
        setError(null);
        if (r.page !== params.page) setParams((p) => ({ ...p, page: r.page }));
      })
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setError(e.message);
        toast.error(e.message);
      })
      .finally(() => !ac.signal.aborted && setLoading(false));
    return () => ac.abort();
  }, [params, reloadKey]);

  // Fetch stats
  useEffect(() => {
    // The server already sent fresh stats with the page; only refetch after changes.
    if (skipFirstStats.current) {
      skipFirstStats.current = false;
      return;
    }
    const ac = new AbortController();
    setStatsLoading(true);
    fetchStats(ac.signal)
      .then(setStats)
      .catch((e: Error) => e.name !== 'AbortError' && console.error('Stats failed', e))
      .finally(() => !ac.signal.aborted && setStatsLoading(false));
    return () => ac.abort();
  }, [reloadKey]);

  // Fetch possible duplicates (again after every change)
  useEffect(() => {
    if (skipFirstDup.current) {
      skipFirstDup.current = false;
      return;
    }
    const ac = new AbortController();
    fetchDuplicates(ac.signal)
      .then(setDupGroups)
      .catch((e: Error) => e.name !== 'AbortError' && console.error('Duplicate check failed', e));
    return () => ac.abort();
  }, [reloadKey]);

  // Restore last upload batch
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(BATCH_KEY) || '[]');
      if (Array.isArray(saved) && saved.every((x) => typeof x === 'string')) setBatchIds(saved);
    } catch {
      /* ignore */
    }
  }, []);
  const updateBatch = useCallback((ids: string[]) => {
    setBatchIds(ids);
    try {
      if (ids.length) localStorage.setItem(BATCH_KEY, JSON.stringify(ids));
      else localStorage.removeItem(BATCH_KEY);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const batchSet = useMemo(() => new Set(batchIds), [batchIds]);

  // ---------- handlers ----------
  const setFilter = (p: Partial<ListParams>) => setParams((prev) => ({ ...prev, ...p, page: 1 }));
  const clearFilters = () => {
    setSearchInput('');
    setFilter({ q: '', hospital: '' });
  };
  const onSort = (k: SortKey) =>
    setParams((p) => ({ ...p, page: 1, sort: k, dir: p.sort === k ? (p.dir === 'asc' ? 'desc' : 'asc') : k === 'createdAt' ? 'desc' : 'asc' }));

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const togglePage = (checked: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      data.data.forEach((r) => (checked ? n.add(r._id) : n.delete(r._id)));
      return n;
    });

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const n = await deleteCertificates(toDelete.ids);
      toast.success(`${fmtNumber(n)} certificate${n === 1 ? '' : 's'} deleted.`);
      const gone = new Set(toDelete.ids);
      setSelected((s) => new Set([...s].filter((id) => !gone.has(id))));
      if (batchIds.some((id) => gone.has(id))) updateBatch(batchIds.filter((id) => !gone.has(id)));
      setToDelete(null);
      backToDuplicates();
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const exportSheet = async (type: 'xlsx' | 'csv') => {
    setExporting(true);
    const t = toast.loading('Preparing export…');
    try {
      const [rows, XLSX] = await Promise.all([fetchAllCertificates({ q: params.q, hospital: params.hospital }), import('xlsx')]);
      if (rows.length === 0) {
        toast.error('Nothing to export.', { id: t });
        return;
      }
      const ws = XLSX.utils.json_to_sheet(
        rows.map((c, i) => ({ 'S. No.': i + 1, 'Certificate No.': c.certificateNo, Name: c.name, Hospital: c.hospital, DOI: c.doi })),
      );
      ws['!cols'] = [{ wch: 7 }, { wch: 18 }, { wch: 32 }, { wch: 50 }, { wch: 12 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Certificates');
      const suffix = params.hospital ? `-${params.hospital.replace(/[^\w]+/g, '-').toLowerCase()}` : '';
      XLSX.writeFile(wb, `certificates${suffix}-${new Date().toISOString().slice(0, 10)}.${type}`, { bookType: type });
      toast.success(`Exported ${fmtNumber(rows.length)} records.`, { id: t });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed.', { id: t });
    } finally {
      setExporting(false);
    }
  };

  const filtered = !!(params.q || params.hospital);
  const selCount = selected.size;
  const rowActions = {
    onDownload: (c: Certificate, tpl?: Parameters<typeof download>[1]) => download(c, tpl),
    onEdit: (c: Certificate) => setFormState({ open: true, cert: c }),
    onDelete: (c: Certificate) => setToDelete({ ids: [c._id], label: `${c.name} (${c.certificateNo})` }),
  };

  const menuItem =
    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-fg-2 data-focus:bg-surface-2 data-focus:text-fg data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:text-subtle';

  return (
    <div className="ssi-rise">
      <PageHeader
        title="Certificates"
        description="Search, add and upload certificate records, then download them using your team's saved templates."
        actions={
          <>
            <Button variant="tool" onClick={() => setEditorOpen(true)}>
              <Settings2 /> Templates
            </Button>
            <Button variant="tool" onClick={() => setQuickOpen(true)}>
              <FileText /> Quick certificate
            </Button>
            <Button variant="secondary" onClick={() => setUploadOpen(true)}>
              <Upload /> Upload Excel
            </Button>
            <Button onClick={() => setFormState({ open: true, cert: null })}>
              <Plus /> Add certificate
            </Button>
          </>
        }
      />

      {/* Stats */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total certificates" icon={<Award />} value={stats ? fmtNumber(stats.totalRecords) : <StatSkeleton loading={statsLoading} />} />
        <StatCard label="Hospitals" icon={<Building2 />} value={stats ? fmtNumber(stats.hospitalCount) : <StatSkeleton loading={statsLoading} />} />
        <StatCard
          label="Doctors"
          icon={<Stethoscope />}
          value={stats ? fmtNumber(stats.doctorsCount) : <StatSkeleton loading={statsLoading} />}
          hint={stats ? `${fmtNumber(stats.staffCount)} staff & others` : undefined}
        />
        <StatCard label="Added in last 30 days" icon={<CalendarPlus />} value={stats ? fmtNumber(stats.last30Days) : <StatSkeleton loading={statsLoading} />} />
      </div>

      {/* Last upload batch */}
      {batchIds.length > 0 && (
        <Card className="mb-5 flex flex-col gap-3 border-success/30 p-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success-soft text-success">
              <FileSpreadsheet className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">{fmtNumber(batchIds.length)} certificates from your last upload</p>
              <p className="text-xs text-muted">Marked “New” in the table. Download them all at once in any template.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => updateBatch([])}>
              Dismiss
            </Button>
            <Button
              size="sm"
              onClick={() =>
                setJob({ title: 'Download last upload', description: `${fmtNumber(batchIds.length)} certificates`, count: batchIds.length, load: () => fetchAllCertificates({ ids: batchIds }) })
              }
            >
              <FileArchive /> Download
            </Button>
          </div>
        </Card>
      )}

      {/* Possible duplicates */}
      {dupGroups.length > 0 && (
        <Card className="mb-5 flex flex-col gap-3 border-warning/40 p-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
              <AlertTriangle className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                {fmtNumber(dupGroups.length)} possible duplicate{dupGroups.length === 1 ? '' : 's'}: same name and hospital
              </p>
              <p className="text-xs text-muted">
                {fmtNumber(dupGroups.reduce((n, g) => n + g.records.length, 0))} records. Review them and keep the right certificate for each person.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => setDupOpen(true)}>
            Review duplicates
          </Button>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0 overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col gap-2.5 border-b border-border-soft p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, hospital, certificate no. or date"
                aria-label="Search certificates"
                className="pl-9"
              />
            </div>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                <Select aria-label="Filter by hospital" value={params.hospital} onChange={(e) => setFilter({ hospital: e.target.value })}>
                  <option value="">All hospitals</option>
                  {params.hospital && !data.hospitals.includes(params.hospital) && <option value={params.hospital}>{params.hospital}</option>}
                  {data.hospitals.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
              <Menu>
                <MenuButton className={cn(buttonVariants({ variant: 'tool' }), 'shrink-0')} disabled={exporting || data.total === 0}>
                  <Download /> <span className="hidden sm:inline">Export</span> <ChevronDown className="!size-3.5 opacity-60" />
                </MenuButton>
                <MenuItems
                  anchor="bottom end"
                  transition
                  className="z-40 w-64 rounded-xl border border-border bg-surface p-1 shadow-pop [--anchor-gap:4px] focus:outline-none transition duration-100 data-closed:opacity-0"
                >
                  <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-subtle">
                    {filtered ? `${fmtNumber(data.total)} matching records` : `All ${fmtNumber(data.total)} records`}
                  </p>
                  <MenuItem>
                    <button type="button" className={menuItem} onClick={() => exportSheet('xlsx')}>
                      <FileSpreadsheet /> Excel spreadsheet (.xlsx)
                    </button>
                  </MenuItem>
                  <MenuItem>
                    <button type="button" className={menuItem} onClick={() => exportSheet('csv')}>
                      <FileText /> CSV file
                    </button>
                  </MenuItem>
                  <MenuSeparator className="my-1 h-px bg-border-soft" />
                  <MenuItem>
                    <button
                      type="button"
                      className={menuItem}
                      onClick={() =>
                        setJob({
                          title: 'Download certificates',
                          description: filtered ? `All ${fmtNumber(data.total)} matching records` : `All ${fmtNumber(data.total)} records`,
                          count: data.total,
                          load: () => fetchAllCertificates({ q: params.q, hospital: params.hospital }),
                        })
                      }
                    >
                      <FileArchive /> Certificate PDFs
                    </button>
                  </MenuItem>
                </MenuItems>
              </Menu>
              <Button variant="tool" size="icon" onClick={refresh} aria-label="Refresh" title="Refresh" className="shrink-0">
                <RefreshCw className={cn(loading && 'animate-spin')} />
              </Button>
            </div>
          </div>

          {/* Active filters / selection bar */}
          {(selCount > 0 || filtered) && (
            <div className={cn('flex flex-wrap items-center gap-2 border-b border-border-soft px-3 py-2 sm:px-4', selCount > 0 && 'bg-accent/[0.04]')}>
              {selCount > 0 ? (
                <>
                  <span className="text-sm font-medium text-accent">{fmtNumber(selCount)} selected</span>
                  <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                    Clear
                  </Button>
                  <div className="ml-auto flex gap-2">
                    <Button
                      variant="tool"
                      size="sm"
                      onClick={() => {
                        const ids = [...selected];
                        setJob({
                          title: 'Download selected certificates',
                          description: `${fmtNumber(ids.length)} selected record${ids.length === 1 ? '' : 's'}`,
                          count: ids.length,
                          load: () => fetchAllCertificates({ ids }),
                          onDone: () => setSelected(new Set()),
                        });
                      }}
                    >
                      <FileArchive /> Download
                    </Button>
                    <Button variant="danger-ghost" size="sm" onClick={() => setToDelete({ ids: [...selected], label: `${fmtNumber(selCount)} selected certificates` })}>
                      <Trash2 /> Delete
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-xs text-muted">
                    {loading ? 'Searching…' : `${fmtNumber(data.total)} result${data.total === 1 ? '' : 's'}`}
                  </span>
                  {params.q && <FilterChip label={`“${params.q}”`} onClear={() => (setSearchInput(''), setFilter({ q: '' }))} />}
                  {params.hospital && <FilterChip label={params.hospital} onClear={() => setFilter({ hospital: '' })} />}
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </>
              )}
            </div>
          )}

          <CertificateTable
            rows={data.data}
            loading={loading}
            total={data.total}
            totalPages={data.totalPages}
            params={params}
            selected={selected}
            highlight={batchSet}
            onToggle={toggle}
            onTogglePage={togglePage}
            onSort={onSort}
            onPage={(page) => setParams((p) => ({ ...p, page: Math.max(1, Math.min(page, data.totalPages)) }))}
            onLimit={(limit) => setFilter({ limit })}
            {...rowActions}
            empty={
              error ? (
                <EmptyState
                  icon={<AlertTriangle />}
                  title="Could not load certificates"
                  description={error}
                  action={
                    <Button variant="secondary" onClick={refresh}>
                      <RefreshCw /> Try again
                    </Button>
                  }
                />
              ) : filtered ? (
                <EmptyState
                  icon={<SearchX />}
                  title="No matching certificates"
                  description="Try a different search or hospital."
                  action={
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Inbox />}
                  title="No certificates yet"
                  description="Add a certificate or upload an Excel sheet to get started."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="secondary" onClick={() => setUploadOpen(true)}>
                        <Upload /> Upload Excel
                      </Button>
                      <Button onClick={() => setFormState({ open: true, cert: null })}>
                        <Plus /> Add certificate
                      </Button>
                    </div>
                  }
                />
              )
            }
          />
        </Card>

        <div className="min-w-0 space-y-5">
          <HospitalBreakdown stats={stats} loading={statsLoading} active={params.hospital} onSelect={(hospital) => setFilter({ hospital })} />
          <Card>
            <CardBody className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05] text-accent">
                  <Settings2 className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">Certificate templates</p>
                  <p className="text-xs text-muted">
                    Default: <span className="font-medium text-fg-2">{settings.templates[settings.defaultTemplate].label}</span>. Change text, fonts, sizes and positions with a live preview.
                  </p>
                </div>
              </div>
              <Button variant="tool" size="sm" className="w-full" onClick={() => setEditorOpen(true)}>
                Edit templates
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Dialogs */}
      <CertificateFormDialog
        open={formState.open}
        cert={formState.cert}
        hospitals={data.hospitals}
        onClose={() => {
          setFormState((s) => ({ ...s, open: false }));
          backToDuplicates();
        }}
        onSaved={(c, created) => {
          if (!created) setData((d) => ({ ...d, data: d.data.map((r) => (r._id === c._id ? c : r)) }));
          refresh();
        }}
      />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => {
          if (deleting) return;
          setToDelete(null);
          backToDuplicates();
        }}
        onConfirm={confirmDelete}
        loading={deleting}
        danger
        title={toDelete && toDelete.ids.length > 1 ? `Delete ${fmtNumber(toDelete.ids.length)} certificates?` : 'Delete certificate?'}
        description={toDelete ? `${toDelete.label} will be permanently removed from the database. This cannot be undone.` : undefined}
        confirmLabel="Delete"
      />
      <GenerateDialog
        open={!!job}
        onClose={() => setJob(null)}
        title={job?.title ?? ''}
        description={job?.description}
        count={job?.count ?? 0}
        loadRecords={job?.load ?? (async () => [])}
        onDone={job?.onDone}
      />
      {used.upload && (
      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(ids) => {
          updateBatch(ids);
          refresh();
        }}
        onDownloadBatch={(ids) => {
          setUploadOpen(false);
          setJob({ title: 'Download uploaded certificates', description: `${fmtNumber(ids.length)} new certificates`, count: ids.length, load: () => fetchAllCertificates({ ids }) });
        }}
      />
      )}
      {used.editor && <TemplateEditor open={editorOpen} onClose={() => setEditorOpen(false)} records={data.data} />}
      {dupOpen || dupGroups.length > 0 ? (
        <DuplicatesDialog
          open={dupOpen}
          onClose={() => setDupOpen(false)}
          groups={dupGroups}
          onDownload={(c) => download(c)}
          onEdit={(c) => {
            setDupOpen(false);
            setReturnToDup(true);
            rowActions.onEdit(c);
          }}
          onDelete={(c) => {
            setDupOpen(false);
            setReturnToDup(true);
            rowActions.onDelete(c);
          }}
          onReviewed={(key) => setDupGroups((gs) => gs.filter((g) => g.key !== key))}
        />
      ) : null}
      {used.quick && <QuickCertificateDialog open={quickOpen} onClose={() => setQuickOpen(false)} />}
    </div>
  );
}

function StatSkeleton({ loading }: { loading: boolean }) {
  return loading ? <span className="mt-1.5 block h-7 w-16 animate-pulse rounded-md bg-surface-2" aria-label="Loading" /> : <span className="text-subtle">—</span>;
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-accent-soft py-0.5 pl-2.5 pr-1 text-xs font-medium text-accent">
      <span className="truncate">{label}</span>
      <button type="button" onClick={onClear} aria-label={`Remove filter ${label}`} className="grid size-5 place-items-center rounded-full hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <X className="size-3" />
      </button>
    </span>
  );
}

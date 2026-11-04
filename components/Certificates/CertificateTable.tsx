'use client';

import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, FileText, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { useTemplates } from './TemplatesContext';
import type { TemplateId } from './templates';
import { fmtNumber, PAGE_SIZES, type Certificate, type ListParams, type SortKey } from './types';

export interface RowActions {
  onDownload: (c: Certificate, tpl?: TemplateId) => void;
  onEdit: (c: Certificate) => void;
  onDelete: (c: Certificate) => void;
}

interface Props extends RowActions {
  rows: Certificate[];
  loading: boolean;
  total: number;
  totalPages: number;
  params: ListParams;
  selected: Set<string>;
  highlight: Set<string>;
  onToggle: (id: string) => void;
  onTogglePage: (checked: boolean) => void;
  onSort: (key: SortKey) => void;
  onPage: (page: number) => void;
  onLimit: (limit: number) => void;
  empty: ReactNode;
}

function Checkbox({ checked, indeterminate, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      ref={(el) => {
        if (el) el.indeterminate = !!indeterminate;
      }}
      onChange={(e) => onChange(e.target.checked)}
      className="size-4 rounded border-border-strong accent-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
    />
  );
}

function RowMenu({ cert, actions }: { cert: Certificate; actions: RowActions }) {
  const { templates, settings } = useTemplates();
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-fg-2 data-focus:bg-surface-2 data-focus:text-fg [&_svg]:size-4 [&_svg]:text-subtle';
  return (
    <Menu>
      <MenuButton
        className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring data-open:bg-surface-2 data-open:text-fg"
        aria-label={`Actions for ${cert.name}`}
      >
        <MoreHorizontal className="size-4" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        transition
        className="z-40 w-60 rounded-xl border border-border bg-surface p-1 shadow-pop [--anchor-gap:4px] focus:outline-none data-closed:scale-95 data-closed:opacity-0 transition duration-100 origin-top-right"
      >
        <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-subtle">Download as</p>
        {templates.map((t) => (
          <MenuItem key={t.id}>
            <button type="button" className={item} onClick={() => actions.onDownload(cert, t.id)}>
              <FileText /> {t.label}
              {settings.defaultTemplate === t.id && <span className="ml-auto text-[11px] text-subtle">Default</span>}
            </button>
          </MenuItem>
        ))}
        <MenuSeparator className="my-1 h-px bg-border-soft" />
        <MenuItem>
          <button type="button" className={item} onClick={() => actions.onEdit(cert)}>
            <Pencil /> Edit details
          </button>
        </MenuItem>
        <MenuSeparator className="my-1 h-px bg-border-soft" />
        <MenuItem>
          <button type="button" className={cn(item, 'text-danger data-focus:bg-danger-soft data-focus:text-danger [&_svg]:text-danger')} onClick={() => actions.onDelete(cert)}>
            <Trash2 /> Delete
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}

function SortHeader({ label, k, params, onSort, className }: { label: string; k: SortKey; params: ListParams; onSort: (k: SortKey) => void; className?: string }) {
  const active = params.sort === k;
  const Icon = !active ? ArrowUpDown : params.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (params.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2.5 font-medium', className)}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn('-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-surface-3 hover:text-fg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring', active && 'text-fg')}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-40')} />
      </button>
    </th>
  );
}

function pageList(current: number, total: number): (number | '…')[] {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push('…');
    out.push(p);
  });
  return out;
}

export default function CertificateTable(props: Props) {
  const { rows, loading, total, totalPages, params, selected, highlight, onToggle, onTogglePage, onSort, onPage, onLimit, empty } = props;
  const { settings } = useTemplates();
  const defaultLabel = settings.templates[settings.defaultTemplate].label;
  const pageSelected = rows.filter((r) => selected.has(r._id)).length;
  const first = total ? (params.page - 1) * params.limit + 1 : 0;
  const last = Math.min(params.page * params.limit, total);

  if (loading && rows.length === 0) {
    return (
      <div className="divide-y divide-border-soft" aria-busy="true" aria-label="Loading certificates">
        {Array.from({ length: Math.min(params.limit, 8) }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
            <Skeleton className="size-4" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="hidden h-4 w-40 md:block" />
            <Skeleton className="hidden h-4 w-20 sm:block" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) return <>{empty}</>;

  return (
    <div className={cn('transition-opacity', loading && 'pointer-events-none opacity-60')} aria-busy={loading}>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-soft bg-surface-2/60 text-xs text-muted">
            <tr>
              <th scope="col" className="w-10 py-2.5 pl-5 pr-2">
                <Checkbox
                  label="Select all on this page"
                  checked={pageSelected > 0 && pageSelected === rows.length}
                  indeterminate={pageSelected > 0 && pageSelected < rows.length}
                  onChange={onTogglePage}
                />
              </th>
              <SortHeader label="Certificate No." k="certificateNo" params={params} onSort={onSort} />
              <SortHeader label="Name" k="name" params={params} onSort={onSort} />
              <SortHeader label="Hospital" k="hospital" params={params} onSort={onSort} />
              <th scope="col" className="px-3 py-2.5 font-medium">Issued</th>
              <SortHeader label="Added" k="createdAt" params={params} onSort={onSort} className="hidden xl:table-cell" />
              <th scope="col" className="w-24 py-2.5 pl-3 pr-5 text-right font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {rows.map((c) => {
              const isSel = selected.has(c._id);
              return (
                <tr key={c._id} className={cn('transition-colors', isSel ? 'bg-accent/[0.05]' : 'hover:bg-surface-2/60')}>
                  <td className="py-3 pl-5 pr-2">
                    <Checkbox label={`Select ${c.name}`} checked={isSel} onChange={() => onToggle(c._id)} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums text-fg">
                    {c.certificateNo}
                    {highlight.has(c._id) && <Badge tone="success" className="ml-2 align-middle">New</Badge>}
                  </td>
                  <td className="max-w-[260px] px-3 py-3 text-fg">
                    <span className="block truncate" title={c.name}>{c.name}</span>
                  </td>
                  <td className="max-w-[300px] px-3 py-3 text-fg-2">
                    <span className="block truncate" title={c.hospital}>{c.hospital}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-fg-2">{c.doi}</td>
                  <td className="hidden whitespace-nowrap px-3 py-3 text-xs text-muted xl:table-cell">
                    {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                  <td className="py-2 pl-3 pr-5">
                    <div className="flex items-center justify-end gap-0.5">
                      <Button variant="ghost" size="icon-sm" onClick={() => props.onDownload(c)} aria-label={`Download ${defaultLabel} certificate for ${c.name}`} title={`Download ${defaultLabel}`}>
                        <Download />
                      </Button>
                      <RowMenu cert={c} actions={props} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden">
        <div className="flex items-center gap-3 border-b border-border-soft px-4 py-2.5 text-xs text-muted">
          <Checkbox
            label="Select all on this page"
            checked={pageSelected > 0 && pageSelected === rows.length}
            indeterminate={pageSelected > 0 && pageSelected < rows.length}
            onChange={onTogglePage}
          />
          Select page
        </div>
        <ul className="divide-y divide-border-soft">
          {rows.map((c) => {
            const isSel = selected.has(c._id);
            return (
              <li key={c._id} className={cn('flex gap-3 px-4 py-3', isSel && 'bg-accent/[0.05]')}>
                <div className="pt-0.5">
                  <Checkbox label={`Select ${c.name}`} checked={isSel} onChange={() => onToggle(c._id)} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{c.name}</p>
                  <p className="truncate text-xs text-fg-2">{c.hospital}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted tabular-nums">
                    <span>{c.certificateNo}</span>
                    <span aria-hidden>·</span>
                    <span>{c.doi}</span>
                    {highlight.has(c._id) && <Badge tone="success">New</Badge>}
                  </p>
                </div>
                <div className="flex shrink-0 items-start gap-0.5">
                  <Button variant="ghost" size="icon-sm" onClick={() => props.onDownload(c)} aria-label={`Download ${defaultLabel} certificate for ${c.name}`}>
                    <Download />
                  </Button>
                  <RowMenu cert={c} actions={props} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Pagination */}
      <div className="flex flex-col gap-3 border-t border-border-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="tabular-nums">
            {fmtNumber(first)}–{fmtNumber(last)} of {fmtNumber(total)}
          </span>
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">Rows</span>
            <Select aria-label="Rows per page" value={params.limit} onChange={(e) => onLimit(Number(e.target.value))} className="h-8 w-[76px] text-xs">
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <Button variant="ghost" size="icon-sm" onClick={() => onPage(params.page - 1)} disabled={params.page <= 1} aria-label="Previous page">
            <ChevronLeft />
          </Button>
          {pageList(params.page, totalPages).map((p, i) =>
            p === '…' ? (
              <span key={`e${i}`} className="px-1 text-xs text-subtle">…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPage(p)}
                aria-current={p === params.page ? 'page' : undefined}
                className={cn(
                  'grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                  p === params.page ? 'bg-accent/[0.07] text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                {p}
              </button>
            ),
          )}
          <Button variant="ghost" size="icon-sm" onClick={() => onPage(params.page + 1)} disabled={params.page >= totalPages} aria-label="Next page">
            <ChevronRight />
          </Button>
        </nav>
      </div>
    </div>
  );
}

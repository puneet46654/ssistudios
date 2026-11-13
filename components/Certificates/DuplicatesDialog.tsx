'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, Download, Pencil, Trash2, Users } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge, EmptyState } from '@/components/ui/misc';
import { markNotDuplicate } from './api';
import { fmtNumber, type Certificate, type DuplicateGroup } from './types';

const added = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';

/**
 * Review records that share the same name and hospital. Nothing is changed automatically:
 * each record can be downloaded, edited or deleted, or the whole group marked "Not a duplicate".
 */
export default function DuplicatesDialog({
  open,
  onClose,
  groups,
  onDownload,
  onEdit,
  onDelete,
  onReviewed,
}: {
  open: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  onDownload: (c: Certificate) => void;
  onEdit: (c: Certificate) => void;
  onDelete: (c: Certificate) => void;
  /** Called after a group is marked "Not a duplicate". */
  onReviewed: (key: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const records = groups.reduce((n, g) => n + g.records.length, 0);

  const notDuplicate = async (g: DuplicateGroup) => {
    setBusy(g.key);
    try {
      await markNotDuplicate(g.records.map((r) => r._id));
      toast.success(`${g.name} marked as not a duplicate.`);
      onReviewed(g.key);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title="Possible duplicates"
      description={
        groups.length
          ? `${fmtNumber(groups.length)} ${groups.length === 1 ? 'person has' : 'people have'} more than one certificate at the same hospital (${fmtNumber(records)} records). Check each one and keep the right record.`
          : 'Records that share the same name and hospital appear here.'
      }
    >
      {groups.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="No duplicates" description="Every person has one certificate per hospital." />
      ) : (
        <ul className="space-y-3">
          {groups.map((g) => (
            <li key={g.key} className="overflow-hidden rounded-2xl border border-border">
              <div className="flex flex-wrap items-center gap-2 border-b border-border-soft bg-surface-2/60 px-4 py-2.5">
                <Users className="size-4 shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">{g.name}</p>
                  <p className="truncate text-xs text-muted">{g.hospital}</p>
                </div>
                <Badge tone={g.sameDate ? 'danger' : 'warning'}>{g.sameDate ? 'Same issue date' : 'Different issue dates'}</Badge>
                <Button variant="ghost" size="sm" onClick={() => notDuplicate(g)} loading={busy === g.key} disabled={!!busy}>
                  Not a duplicate
                </Button>
              </div>
              <ul className="divide-y divide-border-soft">
                {g.records.map((r) => (
                  <li key={r._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[13px] text-fg">{r.certificateNo}</p>
                      <p className="truncate text-xs text-muted">
                        {r.name} · issued {r.doi} · added {added(r.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon-sm" onClick={() => onDownload(r)} aria-label={`Download ${r.certificateNo}`} title="Download">
                        <Download />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => onEdit(r)} aria-label={`Edit ${r.certificateNo}`} title="Edit">
                        <Pencil />
                      </Button>
                      <Button variant="danger-ghost" size="icon-sm" onClick={() => onDelete(r)} aria-label={`Delete ${r.certificateNo}`} title="Delete">
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

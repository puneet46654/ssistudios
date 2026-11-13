'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, FileArchive, FileSpreadsheet } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Dropzone } from '@/components/ui/dropzone';
import { Spinner } from '@/components/ui/misc';
import { formatBytes } from '@/lib/utils';
import { uploadExcel, type UploadResult } from './api';
import { fmtNumber, todayDoi } from './types';

async function downloadSampleSheet() {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([['Certificate No.', 'Name', 'Hospital', 'DOI'], ['', '', '', todayDoi()]]);
  ws['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 45 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Certificates');
  XLSX.writeFile(wb, 'certificates-upload-template.xlsx');
}

export default function UploadDialog({
  open,
  onClose,
  onUploaded,
  onDownloadBatch,
}: {
  open: boolean;
  onClose: () => void;
  onUploaded: (ids: string[]) => void;
  onDownloadBatch: (ids: string[]) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);

  useEffect(() => {
    if (open) {
      setFile(null);
      setResult(null);
    }
  }, [open]);

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const r = await uploadExcel(file);
      setResult(r);
      if (r.ids.length) {
        onUploaded(r.ids);
        toast.success(r.message);
      } else {
        toast.error(r.message);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const s = result?.summary;

  return (
    <Dialog
      open={open}
      onClose={() => !uploading && onClose()}
      size="lg"
      title="Upload from Excel"
      description="Add many certificates at once. The first sheet must have the columns Certificate No., Name, Hospital and DOI."
      footer={
        result ? (
          <>
            <Button variant="secondary" onClick={() => { setFile(null); setResult(null); }}>
              Upload another
            </Button>
            {result.ids.length > 0 ? (
              <Button onClick={() => onDownloadBatch(result.ids)}>
                <FileArchive /> Download {fmtNumber(result.ids.length)} certificate{result.ids.length === 1 ? '' : 's'}
              </Button>
            ) : (
              <Button onClick={onClose}>Done</Button>
            )}
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={downloadSampleSheet} className="mr-auto">
              <FileSpreadsheet /> Blank template
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={upload} disabled={!file} loading={uploading}>
              Upload
            </Button>
          </>
        )
      }
    >
      {!result ? (
        <div className="space-y-3">
          <Dropzone
            multiple={false}
            disabled={uploading}
            maxSize={10 * 1024 * 1024}
            accept={{
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
              'application/vnd.ms-excel': ['.xls'],
              'text/csv': ['.csv'],
            }}
            onFiles={(f) => setFile(f[0] ?? null)}
            title={file ? 'Drop a different file to replace it' : 'Drop an Excel file here or click to browse'}
            hint=".xlsx, .xls or .csv · up to 10 MB · dates as DD-MM-YYYY, DD/MM/YYYY or Excel dates"
            compact={!!file}
          />
          {file && (
            <div className="flex items-center gap-3 rounded-xl border border-border p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-success-soft text-success">
                <FileSpreadsheet className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{file.name}</p>
                <p className="text-xs text-muted">{formatBytes(file.size)}</p>
              </div>
              {!uploading && (
                <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
                  Remove
                </Button>
              )}
            </div>
          )}
          {uploading && (
            <p className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
              <Spinner className="size-4" /> Reading rows and saving to the database…
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`flex items-start gap-3 rounded-xl p-3 ${result.ids.length ? 'bg-success-soft' : 'bg-warning-soft'}`}>
            {result.ids.length ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />}
            <p className="text-sm font-medium text-fg">{result.message}</p>
          </div>
          {s && (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Rows read', s.totalRows],
                ['Added', s.inserted],
                ['Duplicates', s.duplicates],
                ['Invalid', s.invalid],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-border-soft bg-surface-2/60 px-3 py-2">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-fg">{fmtNumber(Number(v))}</dd>
                </div>
              ))}
            </dl>
          )}
          {s && !!s.possibleDuplicates && s.inserted > 0 && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <p className="text-xs text-fg-2">
                <span className="font-semibold text-fg">
                  {fmtNumber(s.possibleDuplicates)} row{s.possibleDuplicates === 1 ? '' : 's'} may be duplicates
                </span>{' '}
                (same name and hospital as an existing record or another row). They were added. Review them under <span className="font-medium">Possible duplicates</span> on the Certificates page.
              </p>
            </div>
          )}
          {s && s.errors.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-fg">Skipped rows</p>
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-border-soft p-3 text-xs text-fg-2">
                {s.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
              {s.duplicates + s.invalid > s.errors.length && <p className="mt-1 text-xs text-subtle">Showing the first {s.errors.length}.</p>}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

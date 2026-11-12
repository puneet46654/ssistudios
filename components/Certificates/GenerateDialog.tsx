'use client';

import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, FileText, Files } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/misc';
import { cn, downloadBlob } from '@/lib/utils';
import { generateCertificate, generatePdfs } from './pdf';
import { useTemplates } from './TemplatesContext';
import type { TemplateId } from './templates';
import { fmtNumber, type Certificate } from './types';

/** Radio-card template chooser. */
export function TemplatePicker({ value, onChange, disabled }: { value: TemplateId; onChange: (v: TemplateId) => void; disabled?: boolean }) {
  const { templates, settings } = useTemplates();
  return (
    <div role="radiogroup" aria-label="Certificate template" className="grid gap-2 sm:grid-cols-3">
      {templates.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(t.id)}
            className={cn(
              'flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-50',
              active ? 'border-accent/50 bg-accent/[0.07]' : 'border-border hover:border-accent/30 hover:bg-surface-2',
            )}
          >
            <span className={cn('flex items-center gap-1.5 text-sm font-medium', active ? 'text-accent' : 'text-fg')}>
              <FileText className="size-4" /> {t.label}
            </span>
            <span className="text-xs text-muted">{t.description.split(' — ')[1] ?? t.description}</span>
            {settings.defaultTemplate === t.id && <span className="mt-1 text-[11px] font-medium text-subtle">Default</span>}
          </button>
        );
      })}
    </div>
  );
}

type Phase = 'idle' | 'loading' | 'generating' | 'done';

/** Generate certificates for a set of records, downloading each one as its own PDF. */
export default function GenerateDialog({
  open,
  onClose,
  title,
  description,
  count,
  loadRecords,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Expected number of records (for display); real count comes from loadRecords. */
  count: number;
  loadRecords: () => Promise<Certificate[]>;
  onDone?: () => void;
}) {
  const { settings, config } = useTemplates();
  const [tpl, setTpl] = useState<TemplateId>(settings.defaultTemplate);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ ok: number; failed: string[]; filename: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setTpl(settings.defaultTemplate);
      setPhase('idle');
      setResult(null);
      setProgress({ done: 0, total: 0 });
    }
  }, [open, settings.defaultTemplate]);

  const busy = phase === 'loading' || phase === 'generating';

  const run = async () => {
    const ac = new AbortController();
    abortRef.current = ac;
    const cfg = config(tpl);
    try {
      setPhase('loading');
      const records = await loadRecords();
      if (records.length === 0) {
        toast.error('No matching certificates were found. They may have been deleted.');
        setPhase('idle');
        return;
      }
      setPhase('generating');
      setProgress({ done: 0, total: records.length });

      if (records.length === 1) {
        const { blob, filename } = await generateCertificate(cfg, records[0]);
        downloadBlob(blob, filename);
        setProgress({ done: 1, total: 1 });
        setResult({ ok: 1, failed: [], filename });
      } else {
        // Each certificate downloads as its own PDF. A short gap between files keeps browsers
        // from dropping rapid back-to-back downloads.
        const { ok, failed } = await generatePdfs(
          cfg,
          records,
          async (blob, filename) => {
            downloadBlob(blob, filename);
            await new Promise((r) => setTimeout(r, 350));
          },
          (done, total) => setProgress({ done, total }),
          ac.signal,
        );
        if (ok === 0) throw new Error('None of the certificates could be generated.');
        setResult({ ok, failed, filename: `${fmtNumber(ok)} separate PDF files` });
      }
      setPhase('done');
      onDone?.();
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        toast('Generation cancelled.');
      } else {
        console.error(e);
        toast.error(e instanceof Error ? e.message : 'Generation failed.');
      }
      setPhase('idle');
    } finally {
      abortRef.current = null;
    }
  };

  const close = () => {
    abortRef.current?.abort();
    onClose();
  };

  const pct = progress.total ? (progress.done / progress.total) * 100 : 0;

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        phase === 'done' ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              {busy ? 'Cancel' : 'Close'}
            </Button>
            <Button onClick={run} loading={busy} disabled={count === 0}>
              {count === 1 ? <FileText /> : <Files />}
              {count === 1 ? 'Download PDF' : `Download ${fmtNumber(count)} PDFs`}
            </Button>
          </>
        )
      }
    >
      {phase === 'done' && result ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl bg-success-soft p-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                {fmtNumber(result.ok)} certificate{result.ok === 1 ? '' : 's'} downloaded
              </p>
              <p className="truncate text-xs text-muted">{result.filename}</p>
            </div>
          </div>
          {result.failed.length > 0 && (
            <div className="rounded-xl bg-danger-soft p-3 text-sm text-danger">
              <p className="font-medium">{result.failed.length} could not be generated:</p>
              <p className="mt-1 text-xs">{result.failed.slice(0, 20).join(', ')}{result.failed.length > 20 ? '…' : ''}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <TemplatePicker value={tpl} onChange={setTpl} disabled={busy} />
          {busy && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex justify-between text-xs text-muted">
                <span>{phase === 'loading' ? 'Fetching records…' : `Generating ${progress.done} of ${progress.total}…`}</span>
                <span className="tabular-nums">{Math.round(pct)}%</span>
              </div>
              <ProgressBar value={phase === 'loading' ? 2 : pct} />
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

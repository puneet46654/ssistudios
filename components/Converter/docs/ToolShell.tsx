'use client';

import { useState, type ReactNode } from 'react';
import type { Accept } from 'react-dropzone';
import { Download, RefreshCw, Square, type LucideIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dropzone } from '@/components/ui/dropzone';
import { ProgressBar } from '@/components/ui/misc';
import { downloadBlob, formatBytes } from '@/lib/utils';
import { ToolLayout } from '../shared/controls';
import { FileQueue } from '../shared/FileQueue';
import { errorMessage, useJobs, type OutputFile, type Processor } from '../shared/useJobs';

interface Common {
  title: string;
  description: string;
  accept: Accept;
  dropTitle: string;
  dropHint: string;
  icon: LucideIcon;
  /** Validate each dropped file; return an error string to reject it. */
  check: (f: File) => string | undefined;
  settings?: ReactNode;
  optionsKey: string;
  /** Called before running; return an error to abort. */
  validate?: () => string | undefined;
}

/** One input → one or more outputs, processed as a batch. */
export function BatchTool({
  noun,
  process,
  zipName,
  ...c
}: Common & { noun: string; process: Processor; zipName: string }) {
  const api = useJobs();
  const pending = api.pendingFor(c.optionsKey).length;

  const run = async () => {
    const err = c.validate?.();
    if (err) {
      toast.error(err);
      return;
    }
    const ok = await api.run(c.optionsKey, process);
    if (ok) toast.success(`Processed ${ok} file${ok > 1 ? 's' : ''}`);
  };

  return (
    <ToolLayout
      main={
        <>
          <Dropzone
            onFiles={(files) => api.add(files, (f) => ({ error: c.check(f) }))}
            accept={c.accept}
            title={c.dropTitle}
            hint={c.dropHint}
          />
          <FileQueue api={api} zipName={zipName} icon={c.icon} stale={c.optionsKey} />
        </>
      }
      side={
        <Card>
          <CardHeader title={c.title} description={c.description} />
          <CardBody className="space-y-5">
            {c.settings}
            {api.running ? (
              <Button className="w-full" size="lg" variant="danger" onClick={api.cancel}>
                <Square /> Stop after current file
              </Button>
            ) : (
              <Button className="w-full" size="lg" onClick={run} disabled={!pending}>
                <RefreshCw />
                {pending ? `${noun} ${pending} file${pending > 1 ? 's' : ''}` : 'Add files to start'}
              </Button>
            )}
          </CardBody>
        </Card>
      }
    />
  );
}

/** Many inputs (ordered) → one output. */
export function CombineTool({
  actionLabel,
  combine,
  minFiles = 1,
  ...c
}: Common & {
  actionLabel: string;
  combine: (files: File[], progress: (p: number) => void) => Promise<OutputFile>;
  minFiles?: number;
}) {
  const api = useJobs();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<(OutputFile & { key: string }) | null>(null);
  const inputs = api.jobs.filter((j) => !j.rejected);
  const signature = `${c.optionsKey}|${inputs.map((j) => j.id).join(',')}`;
  const fresh = result?.key === signature;

  const run = async () => {
    const err = c.validate?.();
    if (err) {
      toast.error(err);
      return;
    }
    if (inputs.length < minFiles) {
      toast.error(`Add at least ${minFiles} files.`);
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      const out = await combine(
        inputs.map((j) => j.file),
        (p) => setProgress(Math.round(p)),
      );
      setResult({ ...out, key: signature });
      setProgress(100);
      toast.success('Done — your file is ready.');
    } catch (e) {
      console.error(e);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      main={
        <>
          <Dropzone
            onFiles={(files) => api.add(files, (f) => ({ error: c.check(f) }))}
            accept={c.accept}
            title={c.dropTitle}
            hint={c.dropHint}
            disabled={busy}
          />
          {inputs.length > 1 && <p className="px-1 text-xs text-muted">Use the arrows to set the order — top comes first.</p>}
          <FileQueue api={{ ...api, running: busy }} title="Order" zipName="files" icon={c.icon} reorderable hideOutputs />
        </>
      }
      side={
        <Card>
          <CardHeader title={c.title} description={c.description} />
          <CardBody className="space-y-5">
            {c.settings}
            {busy && <ProgressBar value={progress} />}
            {result && (
              <div className="flex items-center gap-3 rounded-xl border border-success/20 bg-success-soft px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{result.name}</p>
                  <p className="text-xs text-muted">
                    {formatBytes(result.blob.size)}
                    {!fresh && ' · inputs or options changed since'}
                  </p>
                </div>
                <Button variant="tool" size="sm" onClick={() => downloadBlob(result.blob, result.name)}>
                  <Download /> Save
                </Button>
              </div>
            )}
            <Button className="w-full" size="lg" onClick={run} loading={busy} disabled={inputs.length < minFiles}>
              {!busy && <RefreshCw />}
              {busy ? 'Working…' : inputs.length < minFiles ? `Add ${minFiles > 1 ? `${minFiles}+ files` : 'files'} to start` : actionLabel}
            </Button>
          </CardBody>
        </Card>
      }
    />
  );
}

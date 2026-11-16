'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  GripVertical,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dropzone } from '@/components/ui/dropzone';
import { Badge, ProgressBar } from '@/components/ui/misc';
import { cn, downloadBlob, formatBytes } from '@/lib/utils';
import { baseName, downloadOutputs } from '../shared/download';
import { errorMessage, useJobs, type Job, type OutputFile, type Processor } from '../shared/useJobs';
import { fileKind, rejectFor, type TaskMeta } from '../tasks';
import { videoPoster } from '../video/useFfmpeg';

/* ------------------------------ helpers ------------------------------ */

export function delta(before: number, after: number) {
  if (!before) return null;
  const pct = Math.round(((after - before) / before) * 100);
  if (pct === 0) return { text: '±0%', tone: 'neutral' as const };
  return pct < 0 ? { text: `−${Math.abs(pct)}%`, tone: 'success' as const } : { text: `+${pct}%`, tone: 'warning' as const };
}

function SizeChange({ before, after, count }: { before: number; after: number; count?: number }) {
  const d = delta(before, after);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span>{formatBytes(before)}</span>
      <span aria-hidden>→</span>
      <span className="font-medium text-fg">
        {count && count > 1 ? `${count} files, ` : ''}
        {formatBytes(after)}
      </span>
      {d && (
        <span className={cn('font-semibold', d.tone === 'success' ? 'text-success' : d.tone === 'warning' ? 'text-warning' : 'text-muted')}>
          ({d.text})
        </span>
      )}
    </span>
  );
}

const KIND_ICON = { image: FileImage, pdf: FileText, video: Film, audio: FileAudio, sheet: FileSpreadsheet, text: FileText, unknown: FileText };

const STATUS: Record<Job['status'], { label: string; tone: 'neutral' | 'accent' | 'success' | 'danger' | 'warning' }> = {
  queued: { label: 'Ready', tone: 'neutral' },
  working: { label: 'Working', tone: 'accent' },
  done: { label: 'Done', tone: 'success' },
  error: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'warning' },
};

/* ------------------------------ props ------------------------------ */

interface CommonProps {
  task: TaskMeta;
  /** Files handed over from the home drop zone (consumed once). */
  takeInitial?: () => File[];
  dropHint: string;
  /** Extra per-file checks (size limits etc). Type checks come from the task's inputs. */
  inspect?: (f: File) => { error?: string; warning?: string } | void;
  settings: ReactNode;
  /** Fingerprint of the current options; changing it marks finished files as stale. */
  optionsKey: string;
  validate?: (jobs: Job[]) => string | undefined;
  /** Shown above the settings card (e.g. video engine status). */
  notice?: ReactNode;
  /** Small print under the action. */
  footnote?: ReactNode;
  /** Extra line in a file row (e.g. page count). */
  rowMeta?: (job: Job) => ReactNode;
  onFilesAdded?: (jobs: Job[]) => void;
  /** Called whenever the list changes (add/remove/reorder/clear). */
  onJobsChange?: (jobs: Job[]) => void;
  onCancel?: () => void;
  /** Disable the action, with a reason shown on the button. */
  blocked?: string;
  privacy?: ReactNode;
}

type BatchProps = CommonProps & {
  mode: 'batch';
  process: Processor;
  verb: string;
  noun: [string, string];
  zipName: string;
};

type CombineProps = CommonProps & {
  mode: 'combine';
  combine: (files: File[], progress: (p: number) => void) => Promise<OutputFile>;
  minFiles?: number;
  actionLabel: (n: number) => string;
};

export type WorkspaceProps = BatchProps | CombineProps;

/* ------------------------------ component ------------------------------ */

export function Workspace(props: WorkspaceProps) {
  const { task } = props;
  const api = useJobs();
  const combine = props.mode === 'combine';
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const thumbsRef = useRef(thumbs);
  useEffect(() => {
    thumbsRef.current = thumbs;
  }, [thumbs]);
  useEffect(
    () => () => {
      for (const u of Object.values(thumbsRef.current)) if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    },
    [],
  );

  // combine-mode state
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<(OutputFile & { key: string; inputBytes: number; count: number }) | null>(null);
  const [zipping, setZipping] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const { inspect, onFilesAdded, onJobsChange } = props;
  useEffect(() => {
    onJobsChange?.(api.jobs);
  }, [api.jobs, onJobsChange]);
  const addFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      const added = api.add(files, (f) => {
        const reason = rejectFor(task, f);
        if (reason) return { error: reason };
        return inspect?.(f) || undefined;
      });
      const ok = added.filter((j) => !j.rejected);
      const bad = added.length - ok.length;
      if (bad) toast.error(`${bad} file${bad > 1 ? 's' : ''} can’t be used here — see the list for why.`);
      // thumbnails
      const next: Record<string, string> = {};
      for (const j of ok) {
        if (fileKind(j.file) === 'image' && !/\.(heic|heif|tiff?)$/i.test(j.file.name)) next[j.id] = URL.createObjectURL(j.file);
      }
      if (Object.keys(next).length) setThumbs((t) => ({ ...t, ...next }));
      (async () => {
        for (const j of ok) {
          if (fileKind(j.file) !== 'video' || j.file.size > 1024 ** 3) continue;
          const p = await videoPoster(j.file);
          if (p) setThumbs((t) => ({ ...t, [j.id]: p }));
        }
      })();
      onFilesAdded?.(ok);
    },
    [api, task, inspect, onFilesAdded],
  );

  // Hand-over from the home page: consume once.
  const { takeInitial } = props;
  const tookRef = useRef(false);
  useEffect(() => {
    if (tookRef.current) return;
    tookRef.current = true;
    const f = takeInitial?.() ?? [];
    if (f.length) addFiles(f);
  }, [takeInitial, addFiles]);

  // Dropping anywhere on the page adds files (instead of the browser opening them and losing work).
  const running = api.running || busy;
  useEffect(() => {
    const over = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: globalThis.DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      // the Dropzone handles its own drops
      if ((e.target as HTMLElement | null)?.closest?.('[data-dropzone]')) return;
      e.preventDefault();
      if (running) return;
      addFiles(Array.from(e.dataTransfer.files));
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [addFiles, running]);

  const dropThumb = (id: string) =>
    setThumbs((t) => {
      if (!t[id]) return t;
      if (t[id].startsWith('blob:')) URL.revokeObjectURL(t[id]);
      const next = { ...t };
      delete next[id];
      return next;
    });

  const removeJob = (id: string) => {
    dropThumb(id);
    api.remove(id);
  };

  const startOver = () => {
    for (const u of Object.values(thumbs)) if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    setThumbs({});
    setResult(null);
    setProgress(0);
    api.clear();
  };

  const inputs = api.jobs.filter((j) => !j.rejected);
  const rejected = api.jobs.length - inputs.length;
  const reorderable = combine;

  /* ---------- batch numbers ---------- */
  const pending = combine ? 0 : api.pendingFor(props.optionsKey).length;
  const doneJobs = inputs.filter((j) => j.status === 'done' && j.key === props.optionsKey);
  const allOutputs = doneJobs.flatMap((j) => j.outputs);
  const totalIn = doneJobs.reduce((s, j) => s + j.file.size, 0);
  const totalOut = allOutputs.reduce((s, o) => s + o.blob.size, 0);

  /* ---------- combine numbers ---------- */
  const signature = `${props.optionsKey}|${inputs.map((j) => j.id).join(',')}`;
  const fresh = !!result && result.key === signature;
  const minFiles = props.mode === 'combine' ? (props.minFiles ?? 1) : 1;

  const runBatch = async () => {
    if (props.mode !== 'batch') return;
    const err = props.validate?.(inputs);
    if (err) {
      toast.error(err);
      return;
    }
    const n = await api.run(props.optionsKey, props.process, { onCancel: props.onCancel });
    if (n) toast.success(`${n} file${n > 1 ? 's' : ''} ready`);
  };

  const runCombine = async () => {
    if (props.mode !== 'combine') return;
    const err = props.validate?.(inputs);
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
      const out = await props.combine(
        inputs.map((j) => j.file),
        (p) => setProgress(Math.round(p)),
      );
      setResult({ ...out, key: signature, inputBytes: inputs.reduce((s, j) => s + j.file.size, 0), count: inputs.length });
      setProgress(100);
      toast.success(`${out.name} is ready`);
    } catch (e) {
      console.error(e);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    try {
      setZipping(true);
      if (props.mode === 'batch') await downloadOutputs(allOutputs, props.zipName);
      else if (result) downloadBlob(result.blob, result.name);
    } catch (e) {
      toast.error(`Download failed: ${errorMessage(e)}`);
    } finally {
      setZipping(false);
    }
  };

  const saveJob = async (job: Job) => {
    try {
      await downloadOutputs(job.outputs, baseName(job.file.name));
    } catch (e) {
      toast.error(`Download failed: ${errorMessage(e)}`);
    }
  };

  /* ---------- drag reorder ---------- */
  const onRowDragStart = (e: DragEvent, id: string) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-ssi-row', id);
  };
  const onRowDragOver = (e: DragEvent, idx: number) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    setOverIdx(idx);
  };
  const onRowDrop = (e: DragEvent, idx: number) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    api.moveTo(dragId, idx);
    setDragId(null);
    setOverIdx(null);
  };

  /* ---------- action bar ---------- */
  let action: ReactNode;
  if (running) {
    action = combine ? (
      <div className="space-y-2">
        <ProgressBar value={progress} />
        <Button className="w-full" size="lg" loading disabled>
          Working… {progress}%
        </Button>
      </div>
    ) : (
      <Button className="w-full" size="lg" variant="danger" onClick={api.cancel}>
        <Square /> Stop
      </Button>
    );
  } else if (props.mode === 'batch') {
    const [one, many] = props.noun;
    if (pending > 0) {
      action = (
        <Button className="w-full" size="lg" onClick={runBatch} disabled={!!props.blocked}>
          {props.blocked ?? `${props.verb} ${pending} ${pending === 1 ? one : many}`}
        </Button>
      );
    } else if (allOutputs.length) {
      action = (
        <Button className="w-full" size="lg" onClick={saveAll} loading={zipping}>
          {!zipping && (allOutputs.length > 1 ? <FileArchive /> : <Download />)}
          {allOutputs.length > 1 ? `Download all (${allOutputs.length}, ZIP)` : 'Download'}
        </Button>
      );
    } else {
      action = (
        <Button className="w-full" size="lg" disabled>
          Add files to start
        </Button>
      );
    }
  } else {
    if (fresh && result) {
      action = (
        <Button className="w-full" size="lg" onClick={saveAll}>
          <Download /> Download {result.name}
        </Button>
      );
    } else {
      action = (
        <Button className="w-full" size="lg" onClick={runCombine} disabled={inputs.length < minFiles || !!props.blocked}>
          {props.blocked ??
            (inputs.length < minFiles
              ? minFiles > 1
                ? `Add ${minFiles - inputs.length > 1 ? `${minFiles - inputs.length} more files` : 'one more file'}`
                : 'Add files to start'
              : props.actionLabel(inputs.length))}
        </Button>
      );
    }
  }

  const hasDone = combine ? fresh : allOutputs.length > 0;

  /* ---------- render ---------- */

  // Step 1: nothing added yet — just one big, calm drop area. Settings appear once there are files.
  if (api.jobs.length === 0 && !result) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <div data-dropzone>
          <Dropzone
            onFiles={addFiles}
            disabled={running}
            title={<span className="text-[15px]">Drop files here or click to browse</span>}
            hint={props.dropHint}
            className="[&>div]:py-16 sm:[&>div]:py-20"
          />
        </div>
        {props.notice}
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-subtle">
          <ShieldCheck className="size-3" /> {props.privacy ?? 'Runs in your browser — files never leave your device.'}
        </p>
      </div>
    );
  }

  // Step 2: files on the left, options + one action on the right.
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:items-stretch lg:gap-5">
      {/* left: files */}
      <div className="min-w-0 space-y-4">
        <div data-dropzone>
          <Dropzone
            onFiles={addFiles}
            disabled={running}
            compact={api.jobs.length > 0}
            title={api.jobs.length ? 'Add more files' : 'Drop files here or click to browse'}
            hint={props.dropHint}
          />
        </div>

        {combine && result && (
          <Card className={cn('flex flex-wrap items-center gap-3 p-4', fresh ? 'border-success/25 bg-success-soft' : '')}>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-success">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-fg">{result.name}</p>
              <p className="text-xs text-muted">
                {result.count} file{result.count > 1 ? 's' : ''} · <SizeChange before={result.inputBytes} after={result.blob.size} />
                {!fresh && ' · files or settings changed since — run again to update'}
              </p>
            </div>
            <Button variant="tool" size="sm" onClick={() => downloadBlob(result.blob, result.name)}>
              <Download /> Download
            </Button>
          </Card>
        )}

        {api.jobs.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader
              title={`${combine ? 'Order' : 'Files'} (${inputs.length})`}
              description={
                !combine && doneJobs.length ? (
                  <>
                    {doneJobs.length} of {inputs.length} done · <SizeChange before={totalIn} after={totalOut} />
                  </>
                ) : combine && inputs.length > 1 ? (
                  'Drag rows or use the arrows — the top file comes first.'
                ) : rejected ? (
                  `${rejected} file${rejected > 1 ? 's' : ''} can’t be used`
                ) : undefined
              }
              actions={
                <Button variant="ghost" size="sm" onClick={startOver} disabled={running}>
                  <RotateCcw /> Start over
                </Button>
              }
            />
            <ul className="divide-y divide-border-soft">
              {api.jobs.map((job, i) => {
                const stale = !combine && job.status === 'done' && job.key !== props.optionsKey;
                const st = stale ? { label: 'Settings changed', tone: 'neutral' as const } : STATUS[job.status];
                const outSize = job.outputs.reduce((s, o) => s + o.blob.size, 0);
                const Icon = KIND_ICON[fileKind(job.file)];
                const thumb = thumbs[job.id];
                return (
                  <li
                    key={job.id}
                    draggable={reorderable && !running && !job.rejected}
                    onDragStart={(e) => onRowDragStart(e, job.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverIdx(null);
                    }}
                    onDragOver={(e) => onRowDragOver(e, i)}
                    onDrop={(e) => onRowDrop(e, i)}
                    className={cn(
                      'flex items-start gap-3 px-3 py-3 transition-colors sm:px-5',
                      dragId === job.id && 'opacity-50',
                      overIdx === i && dragId && dragId !== job.id && 'bg-accent/[0.05]',
                      job.rejected && 'bg-surface-2/50',
                    )}
                  >
                    {reorderable && (
                      <span className="mt-3 hidden cursor-grab text-subtle sm:block" aria-hidden>
                        <GripVertical className="size-4" />
                      </span>
                    )}
                    <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-soft bg-surface-2 text-muted">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt=""
                          className="size-full object-cover"
                          onError={() => dropThumb(job.id)}
                        />
                      ) : (
                        <Icon className="size-[18px]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {combine && !job.rejected && <span className="text-xs font-semibold tabular-nums text-subtle">{inputs.indexOf(job) + 1}.</span>}
                        <p className="min-w-0 max-w-full truncate text-sm font-medium text-fg" title={job.file.name}>
                          {job.file.name}
                        </p>
                        {!job.rejected && (!combine || job.status !== 'queued') && (
                          <Badge tone={st.tone} className="shrink-0">
                            {job.status === 'done' && !stale && <CheckCircle2 className="size-3" />}
                            {st.label}
                            {job.status === 'working' && ` ${job.progress}%`}
                          </Badge>
                        )}
                        {job.rejected && <Badge tone="danger">Can’t use</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {!combine && job.status === 'done' && job.outputs.length > 0 && !stale ? (
                          <SizeChange before={job.file.size} after={outSize} count={job.outputs.length} />
                        ) : (
                          formatBytes(job.file.size)
                        )}
                        {props.rowMeta && !job.rejected && <> · {props.rowMeta(job)}</>}
                      </p>
                      {job.status === 'working' && <ProgressBar value={job.progress} className="mt-2" />}
                      {job.warning && job.status !== 'error' && (
                        <p className="mt-1 flex items-start gap-1 text-xs text-warning">
                          <AlertTriangle className="mt-px size-3.5 shrink-0" /> {job.warning}
                        </p>
                      )}
                      {(job.status === 'error' || job.rejected) && job.message && (
                        <p className="mt-1 break-words text-xs text-danger">{job.message}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {reorderable && !job.rejected && (
                        <>
                          <Button variant="ghost" size="icon-sm" aria-label={`Move ${job.file.name} up`} disabled={running || i === 0} onClick={() => api.move(job.id, -1)}>
                            <ArrowUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${job.file.name} down`}
                            disabled={running || i === api.jobs.length - 1}
                            onClick={() => api.move(job.id, 1)}
                          >
                            <ArrowDown />
                          </Button>
                        </>
                      )}
                      {!combine && job.outputs.length > 0 && !stale && (
                        <Button variant="tool" size="sm" onClick={() => saveJob(job)} aria-label={`Download ${job.file.name}`}>
                          <Download />
                          <span className="hidden sm:inline">{job.outputs.length > 1 ? 'ZIP' : 'Save'}</span>
                        </Button>
                      )}
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${job.file.name}`} disabled={running} onClick={() => removeJob(job.id)}>
                        <X />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>

      {/* right: settings + sticky action (display:contents on mobile so the action sticks to the viewport) */}
      <div className="max-lg:contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
        {props.notice}
        <Card>
          <CardHeader title="Options" />
          <CardBody className="space-y-5">{props.settings}</CardBody>
        </Card>
        <div className="sticky bottom-[max(8px,env(safe-area-inset-bottom))] z-20 rounded-2xl border border-border bg-surface/95 p-3 shadow-[0_8px_28px_rgba(15,23,41,0.10)] backdrop-blur-md lg:top-4 lg:bottom-4 lg:p-4 lg:shadow-[0_6px_24px_rgba(15,23,41,0.06)]">
          <div className="space-y-2">
            {action}
            {hasDone && !running && (
              <div className="flex gap-2">
                {props.mode === 'batch' && pending > 0 && allOutputs.length > 0 && (
                  <Button variant="secondary" className="flex-1" onClick={saveAll} loading={zipping}>
                    <Download /> Download {allOutputs.length > 1 ? 'all' : ''}
                  </Button>
                )}
                <Button variant="ghost" className="flex-1" onClick={startOver}>
                  <Plus /> Convert more
                </Button>
              </div>
            )}
            {props.footnote}
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-subtle">
              <ShieldCheck className="size-3" /> {props.privacy ?? 'Runs in your browser — files never leave your device.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Simple settings section heading. */
export function Section({ title, children, hint }: { title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2.5">
      <div>
        <p className="text-[13px] font-medium text-fg">{title}</p>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

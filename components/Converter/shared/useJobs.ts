'use client';

import { useCallback, useRef, useState } from 'react';

export type JobStatus = 'queued' | 'working' | 'done' | 'error' | 'cancelled';

export interface OutputFile {
  name: string;
  blob: Blob;
}

export interface Job {
  id: string;
  file: File;
  status: JobStatus;
  progress: number;
  /** Error or info message for the row. */
  message?: string;
  /** Non-blocking warning, e.g. "large file". */
  warning?: string;
  outputs: OutputFile[];
  /** Options fingerprint the outputs were produced with; changing options marks the job stale. */
  key?: string;
  /** Rejected when added (unsupported input); never processed. */
  rejected?: boolean;
}

export interface JobContext {
  /** Report progress 0..100. */
  progress: (pct: number) => void;
  isCancelled: () => boolean;
  /** Attach a non-fatal warning to the row. */
  warn: (message: string) => void;
}

export type Processor = (job: Job, ctx: JobContext) => Promise<OutputFile[]>;

export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return 'Something went wrong.';
}

/** A file queue with sequential processing, per-file progress and cancellation. */
export function useJobs() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);
  const onCancelRef = useRef<(() => void) | null>(null);

  const patch = useCallback((id: string, p: Partial<Job>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...p } : j)));
  }, []);

  const add = useCallback((files: File[], inspect?: (f: File) => { error?: string; warning?: string } | void) => {
    const items: Job[] = files.map((file) => {
      const r = inspect?.(file) || {};
      return {
        id: newId(),
        file,
        status: r.error ? 'error' : 'queued',
        progress: 0,
        message: r.error,
        rejected: !!r.error,
        warning: r.warning,
        outputs: [],
      };
    });
    setJobs((prev) => [...prev, ...items]);
    return items;
  }, []);

  const remove = useCallback((id: string) => setJobs((prev) => prev.filter((j) => j.id !== id)), []);
  const clear = useCallback(() => setJobs([]), []);

  const move = useCallback((id: string, dir: -1 | 1) => {
    setJobs((prev) => {
      const i = prev.findIndex((j) => j.id === id);
      const k = i + dir;
      if (i < 0 || k < 0 || k >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[k]] = [next[k], next[i]];
      return next;
    });
  }, []);

  /** Move a job to a new index (drag-and-drop reordering). */
  const moveTo = useCallback((id: string, index: number) => {
    setJobs((prev) => {
      const i = prev.findIndex((j) => j.id === id);
      if (i < 0) return prev;
      const next = [...prev];
      const [item] = next.splice(i, 1);
      next.splice(Math.max(0, Math.min(next.length, index)), 0, item);
      return next;
    });
  }, []);

  /** Jobs that still need work for the given options fingerprint. */
  const pendingFor = useCallback(
    (key: string, list: Job[] = jobs) =>
      list.filter((j) => !j.rejected && (j.status !== 'done' || j.key !== key)),
    [jobs],
  );

  /**
   * Process every job that is not already done with `key`.
   * Returns the number of jobs that finished successfully.
   */
  const run = useCallback(
    async (key: string, processor: Processor, opts: { onCancel?: () => void } = {}) => {
      const todo = pendingFor(key);
      if (!todo.length) return 0;
      cancelRef.current = false;
      onCancelRef.current = opts.onCancel ?? null;
      setRunning(true);
      let ok = 0;
      for (const job of todo) {
        if (cancelRef.current) break;
        patch(job.id, { status: 'working', progress: 0, message: undefined, outputs: [], key });
        let last = -1;
        const ctx: JobContext = {
          progress: (pct) => {
            const v = Math.max(0, Math.min(100, Math.round(pct)));
            if (v !== last) {
              last = v;
              patch(job.id, { progress: v });
            }
          },
          isCancelled: () => cancelRef.current,
          warn: (message) => patch(job.id, { warning: message }),
        };
        try {
          const outputs = await processor(job, ctx);
          if (cancelRef.current && !outputs.length) throw new CancelledError();
          patch(job.id, { status: 'done', progress: 100, outputs, key });
          ok++;
        } catch (e) {
          if (cancelRef.current || e instanceof CancelledError) {
            patch(job.id, { status: 'cancelled', progress: 0, message: 'Cancelled', key: undefined });
          } else {
            console.error(e);
            patch(job.id, { status: 'error', progress: 0, message: errorMessage(e), key: undefined });
          }
        }
      }
      setRunning(false);
      onCancelRef.current = null;
      return ok;
    },
    [patch, pendingFor],
  );

  const cancel = useCallback(() => {
    cancelRef.current = true;
    onCancelRef.current?.();
  }, []);

  return { jobs, running, add, remove, clear, move, moveTo, patch, run, cancel, pendingFor };
}

export type JobsApi = ReturnType<typeof useJobs>;

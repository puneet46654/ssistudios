'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Dialog } from '@/components/ui/dialog';
import { Dropzone } from '@/components/ui/dropzone';
import { Tabs } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { GROUPS, TASKS, TASK_BY_SLUG, routeFiles, type Group, type Route, type TaskSlug } from './tasks';

export type HomeFilter = Group | 'all';

function TaskCard({ slug }: { slug: TaskSlug }) {
  const t = TASK_BY_SLUG[slug];
  const Icon = t.icon;
  return (
    <Link
      href={`/converter?task=${slug}`}
      title={t.formats}
      className="group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface px-3.5 py-3 transition-colors hover:border-accent/40 hover:bg-accent/[0.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/[0.07] text-accent">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-fg group-hover:text-accent">{t.title}</span>
        <span className="block truncate text-xs text-muted">{t.blurb}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
    </Link>
  );
}

export default function ConverterHome({
  filter,
  onFilter,
  onOpen,
  recent,
}: {
  filter: HomeFilter;
  onFilter: (f: HomeFilter) => void;
  onOpen: (slug: TaskSlug, files: File[]) => void;
  recent: TaskSlug[];
}) {
  const [choice, setChoice] = useState<Extract<Route, { type: 'choose' }> | null>(null);

  const handle = (files: File[]) => {
    if (!files.length) return;
    const r = routeFiles(files);
    if (r.skipped.length) {
      const first = r.skipped[0];
      toast.error(
        r.skipped.length === 1
          ? `${first.file.name}: ${first.reason}`
          : `${r.skipped.length} files skipped. ${first.file.name}: ${first.reason}`,
        { duration: 7000 },
      );
    }
    if (r.type === 'task') onOpen(r.slug, r.files);
    else if (r.type === 'choose') setChoice(r);
  };

  // Dropping anywhere on the page works too (and stops the browser from opening the file).
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      if ((e.target as HTMLElement | null)?.closest?.('[data-dropzone]')) return;
      e.preventDefault();
      handle(Array.from(e.dataTransfer.files));
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  });

  const groups = GROUPS.filter((g) => filter === 'all' || g.id === filter);
  const multi = choice && choice.options.some((o) => o.files !== choice.options[0].files);

  return (
    <div className="space-y-6">
      <div data-dropzone>
        <Dropzone
          onFiles={handle}
          title={<span className="text-[15px]">Drop any file to start — or click to browse</span>}
          hint="We’ll pick the right tool for you — or choose one below."
          className="[&>div]:py-10 sm:[&>div]:py-12"
        />
        <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-subtle">
          <ShieldCheck className="size-3" /> Everything runs in your browser — files never leave your device.
        </p>
      </div>

      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <Clock className="size-3.5" /> Recent
          </span>
          {recent.map((slug) => {
            const t = TASK_BY_SLUG[slug];
            const Icon = t.icon;
            return (
              <Link
                key={slug}
                href={`/converter?task=${slug}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-accent/30 hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
              >
                <Icon className="size-3.5 text-accent" /> {t.title}
              </Link>
            );
          })}
        </div>
      )}

      <div className="space-y-6">
        <Tabs<HomeFilter>
          value={filter}
          onChange={onFilter}
          items={[{ value: 'all', label: 'All tools' }, ...GROUPS.map((g) => ({ value: g.id as HomeFilter, label: g.title }))]}
        />
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`grp-${g.id}`} className="ssi-rise space-y-2.5">
            <h2 id={`grp-${g.id}`} className="text-[13px] font-semibold uppercase tracking-wide text-subtle">
              {g.title}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {TASKS.filter((t) => t.group === g.id).map((t) => (
                <TaskCard key={t.slug} slug={t.slug} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <Dialog
        open={!!choice}
        onClose={() => setChoice(null)}
        title={multi ? 'What would you like to do?' : 'What do you need to do with this PDF?'}
        description={multi ? 'You dropped different kinds of files. Pick a tool — it will use the matching files.' : choice?.options[0]?.files[0]?.name}
      >
        <div className="grid gap-2">
          {choice?.options.map((o, i) => {
            const t = TASK_BY_SLUG[o.slug];
            const Icon = t.icon;
            return (
              <button
                key={o.slug}
                type="button"
                autoFocus={i === 0}
                onClick={() => {
                  setChoice(null);
                  onOpen(o.slug, o.files);
                }}
                className={cn(
                  'flex items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-accent/30 hover:bg-accent/[0.04] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-accent/15 bg-accent/[0.05] text-accent">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-fg">{t.title}</span>
                  <span className="block text-xs text-muted">{o.slug === 'merge-pdf' && o.files.length === 1 ? 'Add more PDFs on the next screen' : o.note}</span>
                </span>
                <ArrowRight className="size-4 text-subtle" />
              </button>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
}

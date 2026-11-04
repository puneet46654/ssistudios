'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/misc';
import ConverterTask from './ConverterTask';
import ConverterHome, { type HomeFilter } from './ConverterHome';
import { LEGACY_TAB, LEGACY_TOOL, isTaskSlug, type TaskSlug } from './tasks';

/* ------------------------------ recent tasks (localStorage) ------------------------------ */

const RECENT_KEY = 'ssi.converter.recent';
const recentListeners = new Set<() => void>();
function readRecent(): string {
  try {
    return window.localStorage.getItem(RECENT_KEY) ?? '[]';
  } catch {
    return '[]';
  }
}
function pushRecent(slug: TaskSlug) {
  try {
    const list = (JSON.parse(readRecent()) as string[]).filter((s) => s !== slug);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([slug, ...list].slice(0, 4)));
    recentListeners.forEach((l) => l());
  } catch {
    /* ignore */
  }
}
function useRecent(): TaskSlug[] {
  const raw = useSyncExternalStore(
    (cb) => {
      recentListeners.add(cb);
      return () => recentListeners.delete(cb);
    },
    readRecent,
    () => '[]',
  );
  try {
    return (JSON.parse(raw) as string[]).filter(isTaskSlug);
  } catch {
    return [];
  }
}

/* ------------------------------ page ------------------------------ */

export default function ConverterPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const recent = useRecent();

  // URL scheme: ?task=<slug>  ·  legacy ?tab=image|video|docs  ·  legacy ?tab=docs&tool=<old>
  const taskParam = params.get('task');
  const toolParam = params.get('tool');
  const tabParam = params.get('tab');
  const slug: TaskSlug | null = isTaskSlug(taskParam) ? taskParam : toolParam && LEGACY_TOOL[toolParam] ? LEGACY_TOOL[toolParam] : null;
  const filter: HomeFilter = (tabParam && LEGACY_TAB[tabParam]) || 'all';

  // Files dropped on the home page are handed to the workspace once.
  const pending = useRef<File[]>([]);
  const takeInitial = useCallback(() => {
    const f = pending.current;
    pending.current = [];
    return f;
  }, []);

  const open = useCallback(
    (s: TaskSlug, files: File[]) => {
      pending.current = files;
      router.push(`${pathname}?task=${s}`);
    },
    [pathname, router],
  );

  useEffect(() => {
    if (slug) pushRecent(slug);
  }, [slug]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [slug]);

  if (slug) return <ConverterTask key={slug} slug={slug} takeInitial={takeInitial} />;

  return (
    <div className="ssi-rise">
      <PageHeader title="Converter" description="Compress, convert, combine and trim files in your browser — pick a tool or just drop files." />
      <ConverterHome
        filter={filter}
        onFilter={(f) => router.replace(f === 'all' ? pathname : `${pathname}?tab=${f}`, { scroll: false })}
        onOpen={open}
        recent={recent}
      />
    </div>
  );
}

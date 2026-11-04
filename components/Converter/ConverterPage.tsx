'use client';

import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FileText, Film, ImageIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { PageHeader, Skeleton, Tabs } from '@/components/ui/misc';
import { DOC_TOOLS, isDocTool, type DocTool } from './docs/toolList';

type Tab = 'image' | 'video' | 'docs';
const TABS: Tab[] = ['image', 'video', 'docs'];
const isTab = (v: string | null): v is Tab => !!v && (TABS as string[]).includes(v);

function PanelSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
      <Skeleton className="h-52 rounded-2xl" />
      <Card className="space-y-3 p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-12 rounded-full" />
      </Card>
    </div>
  );
}

// Each converter (and its heavy libs) is split into its own chunk.
const ImageConverter = dynamic(() => import('./image/ImageConverter'), { ssr: false, loading: PanelSkeleton });
const VideoConverter = dynamic(() => import('./video/VideoConverter'), { ssr: false, loading: PanelSkeleton });
const DocsConverter = dynamic(() => import('./docs/DocsConverter'), { ssr: false, loading: PanelSkeleton });

export default function ConverterPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = isTab(tabParam) ? tabParam : 'image';
  const toolParam = params.get('tool');
  const tool: DocTool = isDocTool(toolParam) ? toolParam : DOC_TOOLS[0].value;

  // keep visited tabs mounted so queued files survive tab switches
  const [visited, setVisited] = useState<Tab[]>([tab]);
  if (!visited.includes(tab)) setVisited([...visited, tab]);
  const shown = visited.includes(tab) ? visited : [...visited, tab];

  const go = useCallback(
    (next: { tab: Tab; tool?: DocTool }) => {
      const q = new URLSearchParams();
      q.set('tab', next.tab);
      if (next.tab === 'docs') q.set('tool', next.tool ?? tool);
      router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    },
    [pathname, router, tool],
  );

  return (
    <div className="ssi-rise space-y-4 sm:space-y-5">
      <PageHeader
        title="Converter"
        description="Convert images, video, audio and documents right in your browser — files never leave your device."
      />
      <Tabs
        value={tab}
        onChange={(t) => go({ tab: t })}
        items={[
          { value: 'image', label: 'Image', icon: <ImageIcon /> },
          { value: 'video', label: 'Video / Audio', icon: <Film /> },
          { value: 'docs', label: 'Documents', icon: <FileText /> },
        ]}
      />
      {shown.includes('image') && (
        <div hidden={tab !== 'image'}>
          <ImageConverter />
        </div>
      )}
      {shown.includes('video') && (
        <div hidden={tab !== 'video'}>
          <VideoConverter />
        </div>
      )}
      {shown.includes('docs') && (
        <div hidden={tab !== 'docs'}>
          <DocsConverter tool={tool} onToolChange={(t) => go({ tab: 'docs', tool: t })} />
        </div>
      )}
    </div>
  );
}

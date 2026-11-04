'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlipHorizontal2, FlipVertical2, ImageIcon, Info, RefreshCw, RotateCw, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dropzone } from '@/components/ui/dropzone';
import { Field, Input, Label } from '@/components/ui/input';
import { cn, withExtension } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle, ToolLayout } from '../shared/controls';
import { FileQueue } from '../shared/FileQueue';
import { useJobs, type Job } from '../shared/useJobs';
import { FORMAT_EXT, LOSSY, convertImage, detectEncoders, type ImageFormat, type ImageOptions } from './imageCodec';

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const IMAGE_EXT = /\.(png|jpe?g|jfif|webp|avif|gif|bmp|ico|svg|heic|heif|tiff?)$/i;

const DEFAULTS: ImageOptions = {
  format: 'webp',
  quality: 85,
  resize: 'none',
  width: null,
  height: null,
  keepAspect: true,
  percent: 50,
  rotate: 0,
  flipH: false,
  flipV: false,
  background: '#ffffff',
  icoSizes: [16, 32, 48, 256],
};

export default function ImageConverter() {
  const api = useJobs();
  const [opts, setOpts] = useState<ImageOptions>(DEFAULTS);
  const [enc, setEnc] = useState<{ webp: boolean; avif: boolean } | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const thumbsRef = useRef(thumbs);
  useEffect(() => {
    thumbsRef.current = thumbs;
  }, [thumbs]);

  useEffect(() => {
    let alive = true;
    detectEncoders().then((r) => {
      if (!alive) return;
      setEnc(r);
      if (!r.webp) setOpts((o) => (o.format === 'webp' ? { ...o, format: 'png' } : o));
    });
    return () => {
      alive = false;
    };
  }, []);

  // Revoke preview URLs on unmount
  useEffect(() => () => Object.values(thumbsRef.current).forEach((u) => URL.revokeObjectURL(u)), []);

  const set = <K extends keyof ImageOptions>(k: K, v: ImageOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const key = useMemo(() => JSON.stringify(opts), [opts]);
  const pending = api.pendingFor(key).length;

  const onFiles = useCallback(
    (files: File[]) => {
      const added = api.add(files, (f) =>
        f.type.startsWith('image/') || IMAGE_EXT.test(f.name) ? undefined : { error: 'Not an image file.' },
      );
      const next: Record<string, string> = {};
      for (const j of added) if (!j.rejected) next[j.id] = URL.createObjectURL(j.file);
      setThumbs((t) => ({ ...t, ...next }));
    },
    [api],
  );

  const dropThumb = (id: string) => {
    setThumbs((t) => {
      if (t[id]) URL.revokeObjectURL(t[id]);
      const { [id]: _, ...rest } = t;
      void _;
      return rest;
    });
  };

  const queueApi = {
    ...api,
    remove: (id: string) => {
      dropThumb(id);
      api.remove(id);
    },
    clear: () => {
      Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u));
      setThumbs({});
      api.clear();
    },
  };

  const convert = async () => {
    if (opts.resize === 'dimensions' && !opts.width && !opts.height) {
      toast.error('Enter a width or a height to resize to.');
      return;
    }
    if (opts.format === 'ico' && !opts.icoSizes.length) {
      toast.error('Pick at least one icon size.');
      return;
    }
    const snapshot = opts;
    const ok = await api.run(key, async (job: Job, ctx) => {
      ctx.progress(10);
      const blob = await convertImage(job.file, snapshot);
      return [{ name: withExtension(job.file.name, FORMAT_EXT[snapshot.format]), blob }];
    });
    if (ok) toast.success(`Converted ${ok} image${ok > 1 ? 's' : ''}`);
  };

  const formats: { value: ImageFormat; label: string; disabled?: boolean; title?: string }[] = [
    { value: 'png', label: 'PNG' },
    { value: 'jpeg', label: 'JPEG' },
    { value: 'webp', label: 'WebP', disabled: enc ? !enc.webp : false, title: enc && !enc.webp ? 'Your browser cannot encode WebP' : undefined },
    { value: 'avif', label: 'AVIF', disabled: !enc?.avif, title: enc && !enc.avif ? 'Your browser cannot encode AVIF (try Chrome or Edge)' : undefined },
    { value: 'bmp', label: 'BMP' },
    { value: 'ico', label: 'ICO' },
    { value: 'pdf', label: 'PDF' },
  ];

  const lossy = LOSSY.includes(opts.format);

  return (
    <ToolLayout
      main={
        <>
          <Dropzone
            onFiles={onFiles}
            accept={{ 'image/*': ['.heic', '.heif', '.ico', '.svg', '.avif', '.bmp', '.tif', '.tiff', '.jfif'] }}
            title="Drop images here or click to browse"
            hint="PNG, JPEG, WebP, AVIF, GIF, BMP, SVG, ICO — HEIC/TIFF where your browser can decode them"
          />
          <FileQueue
            api={queueApi}
            title="Images"
            zipName="converted-images"
            icon={ImageIcon}
            stale={key}
            thumb={(job) =>
              thumbs[job.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumbs[job.id]}
                  alt=""
                  className="size-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : null
            }
          />
        </>
      }
      side={
        <Card>
          <CardHeader title="Output settings" description="Applied to every image in the list." />
          <CardBody className="space-y-5">
            <ChoiceGroup label="Convert to" value={opts.format} onChange={(v) => set('format', v)} options={formats} columns={4} />

            {lossy && (
              <RangeField
                label="Quality"
                min={1}
                max={100}
                value={opts.quality}
                onChange={(v) => set('quality', v)}
                display={`${opts.quality}%`}
                hint={opts.format === 'pdf' ? 'Used when the image is embedded as JPEG.' : 'Lower = smaller file.'}
              />
            )}

            {(opts.format === 'jpeg' || opts.format === 'bmp') && (
              <Field label="Background for transparent areas">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={opts.background}
                    onChange={(e) => set('background', e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-border bg-surface p-1"
                    aria-label="Background colour"
                  />
                  <span className="text-xs uppercase text-muted">{opts.background}</span>
                </div>
              </Field>
            )}

            {opts.format === 'ico' && (
              <div className="flex flex-col gap-1.5">
                <Label>Icon sizes (px)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ICO_SIZES.map((s) => {
                    const on = opts.icoSizes.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set('icoSizes', on ? opts.icoSizes.filter((x) => x !== s) : [...opts.icoSizes, s])}
                        className={cn(
                          'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                          on ? 'border-accent/40 bg-accent/[0.07] text-accent' : 'border-border bg-surface text-muted hover:text-fg',
                        )}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted">Non-square images are centred on a transparent square.</p>
              </div>
            )}

            <div className="space-y-3 border-t border-border-soft pt-4">
              <ChoiceGroup
                label="Resize"
                value={opts.resize}
                onChange={(v) => set('resize', v)}
                options={[
                  { value: 'none', label: 'Original' },
                  { value: 'dimensions', label: 'Pixels' },
                  { value: 'percent', label: 'Percent' },
                ]}
              />
              {opts.resize === 'dimensions' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Width">
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="auto"
                        value={opts.width ?? ''}
                        onChange={(e) => set('width', e.target.value ? Math.max(1, Number(e.target.value)) : null)}
                      />
                    </Field>
                    <Field label="Height">
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="auto"
                        value={opts.height ?? ''}
                        onChange={(e) => set('height', e.target.value ? Math.max(1, Number(e.target.value)) : null)}
                      />
                    </Field>
                  </div>
                  <Toggle
                    checked={opts.keepAspect}
                    onChange={(v) => set('keepAspect', v)}
                    label="Keep aspect ratio"
                    hint="With both values set, the image fits inside that box."
                  />
                </>
              )}
              {opts.resize === 'percent' && (
                <RangeField label="Scale" min={5} max={400} step={5} value={opts.percent} onChange={(v) => set('percent', v)} display={`${opts.percent}%`} />
              )}
            </div>

            <div className="space-y-3 border-t border-border-soft pt-4">
              <ChoiceGroup
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCw className="size-3.5 text-muted" /> Rotate
                  </span>
                }
                value={String(opts.rotate) as '0' | '90' | '180' | '270'}
                onChange={(v) => set('rotate', Number(v) as ImageOptions['rotate'])}
                columns={4}
                options={[
                  { value: '0', label: '0°' },
                  { value: '90', label: '90°' },
                  { value: '180', label: '180°' },
                  { value: '270', label: '270°' },
                ]}
              />
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Toggle
                  checked={opts.flipH}
                  onChange={(v) => set('flipH', v)}
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <FlipHorizontal2 className="size-3.5 text-muted" /> Flip horizontal
                    </span>
                  }
                />
                <Toggle
                  checked={opts.flipV}
                  onChange={(v) => set('flipV', v)}
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <FlipVertical2 className="size-3.5 text-muted" /> Flip vertical
                    </span>
                  }
                />
              </div>
            </div>

            <Note icon={<ShieldCheck />}>
              Everything runs in your browser — nothing is uploaded. Images are re-encoded, so EXIF data (camera, GPS location) is
              removed; photo orientation is applied first.
            </Note>
            {enc && !enc.avif && (
              <Note icon={<Info />}>AVIF output isn’t available in this browser. Chrome and Edge support it.</Note>
            )}

            <Button className="w-full" size="lg" onClick={convert} loading={api.running} disabled={!pending}>
              {!api.running && <RefreshCw />}
              {api.running ? 'Converting…' : pending ? `Convert ${pending} image${pending > 1 ? 's' : ''}` : 'Add images to convert'}
            </Button>
          </CardBody>
        </Card>
      }
    />
  );
}

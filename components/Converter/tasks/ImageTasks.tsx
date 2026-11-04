'use client';

import { useEffect, useMemo, useState } from 'react';
import { FlipHorizontal2, FlipVertical2, Info, RotateCcw, RotateCw } from 'lucide-react';
import { Field, Input, Label, Select } from '@/components/ui/input';
import { formatBytes, withExtension } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle } from '../shared/controls';
import type { Job, JobContext, OutputFile } from '../shared/useJobs';
import { TASK_BY_SLUG } from '../tasks';
import { canFitSize, encodeImage } from '../image/fitToSize';
import { FORMAT_EXT, LOSSY, detectEncoders, type ImageFormat, type ImageOptions } from '../image/imageCodec';
import { imagesToPdf, PAGE_SIZES, type ImagesToPdfOptions, type PageSizeName } from '../docs/docTools';
import { Workspace } from '../workspace/Workspace';
import { Advanced, PresetCards, Summary, TargetSize } from '../workspace/parts';
import { targetBytes, useTaskSettings, type PresetDef, type TargetState } from '../workspace/useTaskSettings';

const IMG_HINT = 'JPG, PNG, WebP, AVIF, GIF, BMP, SVG, ICO · HEIC/TIFF where your browser can open them';
const BIG_IMAGE = 50 * 1024 * 1024;
const inspectImage = (f: File) => (f.size > BIG_IMAGE ? { warning: 'Very large image — this may take a while.' } : undefined);

type Fmt = ImageFormat | 'same';

const BASE: ImageOptions = {
  format: 'jpeg',
  quality: 100,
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
  maxSide: null,
};

/** "Same as original" → the input's own format when we can encode it, else JPEG (photos) / PNG (graphics). */
function resolveFormat(f: Fmt, file: File, enc: Enc): ImageFormat {
  if (f !== 'same') return f;
  const t = file.type.toLowerCase();
  const n = file.name.toLowerCase();
  if (t === 'image/png' || n.endsWith('.png')) return 'png';
  if (t === 'image/webp' || n.endsWith('.webp')) return enc.webp ? 'webp' : 'png';
  if (t === 'image/avif' || n.endsWith('.avif')) return enc.avif ? 'avif' : 'jpeg';
  if (/gif|svg|ico|bmp/.test(t) || /\.(gif|svg|ico|bmp)$/.test(n)) return 'png';
  return 'jpeg';
}

const FMT_LABEL: Record<ImageFormat, string> = { jpeg: 'JPG', png: 'PNG', webp: 'WebP', avif: 'AVIF', bmp: 'BMP', ico: 'ICO', pdf: 'PDF' };

type Enc = { webp: boolean; avif: boolean };
function useEncoders(): Enc {
  const [enc, setEnc] = useState<Enc>({ webp: true, avif: false });
  useEffect(() => {
    let alive = true;
    detectEncoders().then((r) => alive && setEnc(r));
    return () => {
      alive = false;
    };
  }, []);
  return enc;
}

const SIZE_EXAMPLES = [
  { label: '100 KB', value: 100, unit: 'KB' as const },
  { label: '200 KB', value: 200, unit: 'KB' as const },
  { label: '500 KB', value: 500, unit: 'KB' as const },
  { label: '1 MB', value: 1, unit: 'MB' as const },
  { label: '2 MB', value: 2, unit: 'MB' as const },
];

const DEFAULT_TARGET: TargetState = { enabled: false, value: 200, unit: 'KB' };

async function runImage(job: Job, ctx: JobContext, o: ImageOptions, target: number | null, compress: boolean): Promise<OutputFile[]> {
  ctx.progress(5);
  const r = await encodeImage(job.file, o, canFitSize(o.format) ? target : null, ctx.progress);
  if (target && canFitSize(o.format)) {
    if (r.over) ctx.warn(`Couldn’t get under ${formatBytes(target)} — this is the smallest at ${r.width}×${r.height} px.`);
    else if (r.scaled) ctx.warn(`Scaled to ${r.width}×${r.height} px (quality ${r.quality}%) to fit under ${formatBytes(target)}.`);
    else if (LOSSY.includes(o.format) && r.quality < o.quality) ctx.warn(`Quality ${r.quality}% to fit under ${formatBytes(target)}.`);
  } else if (compress && r.blob.size >= job.file.size) {
    ctx.warn('Already well compressed — the result isn’t smaller. Try “Smallest” or set a target size.');
  }
  return [{ name: withExtension(job.file.name, FORMAT_EXT[o.format]), blob: r.blob }];
}

function QualitySlider({ value, onChange, format }: { value: number; onChange: (v: number) => void; format: Fmt }) {
  if (format !== 'same' && !LOSSY.includes(format)) return null;
  const label = value >= 95 ? 'Maximum' : value >= 80 ? 'High' : value >= 60 ? 'Medium' : 'Low';
  return (
    <RangeField
      label="Quality"
      min={10}
      max={100}
      value={value}
      onChange={onChange}
      display={`${value}% · ${label}`}
      hint={format === 'same' ? 'Applies to JPG/WebP/AVIF outputs. PNG stays lossless.' : 'Lower = smaller file with more visible artefacts.'}
    />
  );
}

function BackgroundField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Fill for transparent areas" hint="JPG and BMP can’t store transparency.">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 cursor-pointer rounded-lg border border-border bg-surface p-1"
          aria-label="Fill colour"
        />
        <span className="text-xs uppercase text-muted">{value}</span>
      </div>
    </Field>
  );
}

const MAX_SIDES = [null, 3840, 2560, 1920, 1600, 1280, 1080, 1024, 800, 640, 400] as const;
function MaxSideSelect({ value, onChange, label = 'Longest side' }: { value: number | null; onChange: (v: number | null) => void; label?: string }) {
  return (
    <Field label={label} hint="Larger images are scaled down; smaller ones are never enlarged.">
      <Select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        {MAX_SIDES.map((s) => (
          <option key={s ?? 'orig'} value={s ?? ''}>
            {s ? `Max ${s} px` : 'Original size'}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/* ================================ Compress image ================================ */

interface CompressOpts {
  format: Fmt;
  quality: number;
  maxSide: number | null;
  background: string;
}
const COMPRESS_DEFAULTS: CompressOpts = { format: 'same', quality: 100, maxSide: null, background: '#ffffff' };
const COMPRESS_PRESETS: PresetDef<CompressOpts>[] = [
  { id: 'web', title: 'Web', outcome: 'WebP · max 1920 px · much smaller, slight quality loss', values: { format: 'webp', quality: 80, maxSide: 1920 }, target: null },
  { id: 'email', title: 'Email', outcome: 'JPG · max 1600 px · opens everywhere, slight quality loss', values: { format: 'jpeg', quality: 78, maxSide: 1600 }, target: null },
  { id: 'smallest', title: 'Smallest', outcome: 'WebP · max 1280 px · visibly lower quality', values: { format: 'webp', quality: 55, maxSide: 1280 }, target: null },
];

export function CompressImageTask({ takeInitial }: { takeInitial: () => File[] }) {
  const enc = useEncoders();
  const s = useTaskSettings('compress-image', COMPRESS_DEFAULTS, COMPRESS_PRESETS, { defaultTarget: DEFAULT_TARGET });
  const o = s.opts;
  const target = targetBytes(s.target);
  const key = JSON.stringify([o, target]);
  const formats: { value: Fmt; label: string; disabled?: boolean; title?: string }[] = [
    { value: 'same', label: 'Same' },
    { value: 'jpeg', label: 'JPG' },
    { value: 'webp', label: 'WebP', disabled: !enc.webp },
    { value: 'avif', label: 'AVIF', disabled: !enc.avif, title: enc.avif ? undefined : 'Your browser can’t create AVIF (Chrome and Edge can)' },
    { value: 'png', label: 'PNG' },
  ];
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['compress-image']}
      takeInitial={takeInitial}
      dropHint={IMG_HINT}
      inspect={inspectImage}
      optionsKey={key}
      verb="Compress"
      noun={['image', 'images']}
      zipName="compressed-images"
      process={(job, ctx) => {
        const fmt = resolveFormat(o.format, job.file, enc);
        return runImage(job, ctx, { ...BASE, format: fmt, quality: o.quality, maxSide: o.maxSide, background: o.background }, target, true);
      }}
      settings={
        <>
          <PresetCards
            presets={COMPRESS_PRESETS}
            value={s.preset}
            onChange={s.selectPreset}
            custom={{ outcome: `${s.custom.format === 'same' ? 'Same format' : FMT_LABEL[s.custom.format]} · quality ${s.custom.quality}%${s.custom.maxSide ? ` · max ${s.custom.maxSide} px` : ' · original size'}` }}
          />
          <Note icon={<Info />}>Compressing trades some quality for size. Choose Custom at 100% to keep full quality.</Note>
          <TargetSize
            value={s.target}
            onChange={s.setTarget}
            examples={SIZE_EXAMPLES}
            hint="For upload portals, e.g. “JPG under 200 KB”. Quality is lowered first, then pixels if needed."
          />
          <Advanced>
            <ChoiceGroup label="Format" value={o.format} onChange={(v) => s.set('format', v)} options={formats} columns={4} />
            <QualitySlider value={o.quality} onChange={(v) => s.set('quality', v)} format={o.format} />
            <MaxSideSelect value={o.maxSide} onChange={(v) => s.set('maxSide', v)} />
            {o.format === 'jpeg' && <BackgroundField value={o.background} onChange={(v) => s.set('background', v)} />}
            <p className="text-xs text-muted">Photo orientation is applied and hidden metadata (camera, GPS location) is removed.</p>
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Convert image ================================ */

interface ConvertOpts {
  format: ImageFormat;
  quality: number;
  background: string;
  icoSizes: number[];
  maxSide: number | null;
}
const CONVERT_DEFAULTS: ConvertOpts = { format: 'jpeg', quality: 100, background: '#ffffff', icoSizes: [16, 32, 48, 256], maxSide: null };
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

export function ConvertImageTask({ takeInitial }: { takeInitial: () => File[] }) {
  const enc = useEncoders();
  const presets = useMemo<PresetDef<ConvertOpts>[]>(
    () => [
      { id: 'jpeg', title: 'JPG', outcome: 'Works everywhere · best for photos', values: { format: 'jpeg' } },
      { id: 'png', title: 'PNG', outcome: 'Lossless · keeps transparency', values: { format: 'png' } },
      { id: 'webp', title: 'WebP', outcome: 'Modern web format · smaller', values: { format: 'webp' }, disabled: !enc.webp, disabledReason: 'Not available in this browser' },
      { id: 'avif', title: 'AVIF', outcome: 'Smallest modern format', values: { format: 'avif' }, disabled: !enc.avif, disabledReason: 'Needs Chrome or Edge' },
      { id: 'pdf', title: 'PDF', outcome: 'One PDF page per image', values: { format: 'pdf' } },
      { id: 'ico', title: 'ICO', outcome: 'Windows / website icon', values: { format: 'ico' } },
    ],
    [enc.webp, enc.avif],
  );
  const s = useTaskSettings('image-converter', CONVERT_DEFAULTS, [], { defaultTarget: DEFAULT_TARGET });
  const o = s.opts;
  const fittable = canFitSize(o.format);
  const target = fittable ? targetBytes(s.target) : null;
  const key = JSON.stringify([o, target]);
  const lossy = LOSSY.includes(o.format);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['image-converter']}
      takeInitial={takeInitial}
      dropHint={IMG_HINT}
      inspect={inspectImage}
      optionsKey={key}
      verb={`Convert to ${FMT_LABEL[o.format]} ·`}
      noun={['image', 'images']}
      zipName={`images-${FMT_LABEL[o.format].toLowerCase()}`}
      validate={() => (o.format === 'ico' && !o.icoSizes.length ? 'Pick at least one icon size.' : undefined)}
      process={(job, ctx) => runImage(job, ctx, { ...BASE, ...o }, target, false)}
      settings={
        <>
          {/* Format cards double as presets; any advanced change keeps the chosen format. */}
          <PresetCards label="Convert to" presets={presets} value={o.format} onChange={(id) => s.set('format', id as ImageFormat)} />
          <Summary>
            {lossy
              ? `${FMT_LABEL[o.format]} at ${o.quality}% quality${o.quality === 100 ? ' (maximum)' : ''}${o.maxSide ? ` · max ${o.maxSide} px` : ' · original size'}.`
              : o.format === 'png'
                ? 'Lossless PNG — every pixel kept.'
                : o.format === 'ico'
                  ? `Icon with sizes ${[...o.icoSizes].sort((a, b) => a - b).join(', ')} px.`
                  : 'Uncompressed BMP.'}
          </Summary>
          <TargetSize
            value={s.target}
            onChange={s.setTarget}
            examples={SIZE_EXAMPLES}
            disabled={!fittable}
            disabledReason="Not available for ICO or BMP."
            hint="Off by default — images keep full quality unless you need a size limit."
          />
          {o.format === 'ico' && (
            <div className="flex flex-col gap-1.5">
              <Label>Icon sizes (px)</Label>
              <div className="flex flex-wrap gap-1.5">
                {ICO_SIZES.map((n) => {
                  const on = o.icoSizes.includes(n);
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      onClick={() => s.set('icoSizes', on ? o.icoSizes.filter((x) => x !== n) : [...o.icoSizes, n])}
                      className={
                        on
                          ? 'h-8 rounded-lg border border-accent/40 bg-accent/[0.07] px-2.5 text-xs font-medium text-accent'
                          : 'h-8 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-muted hover:text-fg'
                      }
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted">Non-square images are centred on a transparent square.</p>
            </div>
          )}
          <Advanced>
            {lossy && <QualitySlider value={o.quality} onChange={(v) => s.set('quality', v)} format={o.format} />}
            {o.format !== 'ico' && <MaxSideSelect value={o.maxSide} onChange={(v) => s.set('maxSide', v)} />}
            {(o.format === 'jpeg' || o.format === 'bmp') && <BackgroundField value={o.background} onChange={(v) => s.set('background', v)} />}
            <p className="text-xs text-muted">
              HEIC (iPhone) photos open in Safari and in Chrome/Edge on some systems. If one fails, export it as JPG from Photos first.
            </p>
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Resize & rotate ================================ */

interface ResizeOpts {
  mode: 'fit' | 'exact' | 'percent';
  maxSide: number | null;
  width: number | null;
  height: number | null;
  keepAspect: boolean;
  percent: number;
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  format: Fmt;
  quality: number;
  background: string;
}
const RESIZE_DEFAULTS: ResizeOpts = {
  mode: 'exact',
  maxSide: null,
  width: null,
  height: null,
  keepAspect: true,
  percent: 50,
  rotate: 0,
  flipH: false,
  flipV: false,
  format: 'same',
  quality: 100,
  background: '#ffffff',
};
const RESIZE_PRESETS: PresetDef<ResizeOpts>[] = [
  { id: 'hd', title: 'Full HD', outcome: 'Longest side 1920 px · web & slides', values: { mode: 'fit', maxSide: 1920 } },
  { id: 'social', title: 'Social', outcome: 'Longest side 1080 px', values: { mode: 'fit', maxSide: 1080 } },
  { id: 'thumb', title: 'Thumbnail', outcome: 'Longest side 400 px', values: { mode: 'fit', maxSide: 400 } },
  { id: 'half', title: 'Half size', outcome: '50% of the original', values: { mode: 'percent', percent: 50 } },
  { id: 'none', title: 'Keep size', outcome: 'Only rotate / flip / convert', values: { mode: 'fit', maxSide: null } },
];

export function ResizeImageTask({ takeInitial }: { takeInitial: () => File[] }) {
  const enc = useEncoders();
  const s = useTaskSettings('resize-image', RESIZE_DEFAULTS, RESIZE_PRESETS, { defaultPreset: 'hd' });
  const o = s.opts;
  const key = JSON.stringify(o);
  const toEngine = (fmt: ImageFormat): ImageOptions => ({
    ...BASE,
    format: fmt,
    quality: o.quality,
    background: o.background,
    rotate: o.rotate,
    flipH: o.flipH,
    flipV: o.flipV,
    keepAspect: o.keepAspect,
    resize: o.mode === 'exact' ? (o.width || o.height ? 'dimensions' : 'none') : o.mode === 'percent' ? 'percent' : 'none',
    width: o.width,
    height: o.height,
    percent: o.percent,
    maxSide: o.mode === 'fit' ? o.maxSide : null,
  });
  const rotateBy = (d: 90 | -90) => s.set('rotate', (((o.rotate + d) % 360) + 360) % 360 as ResizeOpts['rotate']);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['resize-image']}
      takeInitial={takeInitial}
      dropHint={IMG_HINT}
      inspect={inspectImage}
      optionsKey={key}
      verb="Resize"
      noun={['image', 'images']}
      zipName="resized-images"
      validate={() => (o.mode === 'exact' && !o.width && !o.height && !o.rotate && !o.flipH && !o.flipV ? 'Enter a width or a height.' : undefined)}
      process={(job, ctx) => runImage(job, ctx, toEngine(resolveFormat(o.format, job.file, enc)), null, false)}
      settings={
        <>
          <PresetCards presets={RESIZE_PRESETS} value={s.preset} onChange={s.selectPreset} custom={{ title: 'Exact size', outcome: 'Width × height in pixels' }} />
          {s.preset === 'custom' && (
            <div className="space-y-3">
              <ChoiceGroup
                label="Resize by"
                value={o.mode}
                onChange={(v) => s.set('mode', v)}
                options={[
                  { value: 'exact', label: 'Pixels' },
                  { value: 'percent', label: 'Percent' },
                  { value: 'fit', label: 'Longest side' },
                ]}
              />
              {o.mode === 'exact' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Width (px)">
                      <Input type="number" min={1} inputMode="numeric" placeholder="auto" value={o.width ?? ''} onChange={(e) => s.set('width', e.target.value ? Math.max(1, Number(e.target.value)) : null)} />
                    </Field>
                    <Field label="Height (px)">
                      <Input type="number" min={1} inputMode="numeric" placeholder="auto" value={o.height ?? ''} onChange={(e) => s.set('height', e.target.value ? Math.max(1, Number(e.target.value)) : null)} />
                    </Field>
                  </div>
                  <Toggle checked={o.keepAspect} onChange={(v) => s.set('keepAspect', v)} label="Keep proportions" hint="With both values set, the image fits inside that box without stretching." />
                </>
              )}
              {o.mode === 'percent' && (
                <RangeField label="Scale" min={5} max={400} step={5} value={o.percent} onChange={(v) => s.set('percent', v)} display={`${o.percent}%`} />
              )}
              {o.mode === 'fit' && <MaxSideSelect value={o.maxSide} onChange={(v) => s.set('maxSide', v)} />}
            </div>
          )}
          <div className="space-y-2.5 border-t border-border-soft pt-4">
            <Label>Rotate & flip</Label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => rotateBy(-90)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-fg hover:border-accent/30 hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
                <RotateCcw className="size-3.5" /> Left
              </button>
              <button type="button" onClick={() => rotateBy(90)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-fg hover:border-accent/30 hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
                <RotateCw className="size-3.5" /> Right
              </button>
              <button type="button" aria-pressed={o.flipH} onClick={() => s.set('flipH', !o.flipH)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring ${o.flipH ? 'border-accent/40 bg-accent/[0.07] text-accent' : 'border-border bg-surface text-fg hover:text-accent'}`}>
                <FlipHorizontal2 className="size-3.5" /> Mirror
              </button>
              <button type="button" aria-pressed={o.flipV} onClick={() => s.set('flipV', !o.flipV)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring ${o.flipV ? 'border-accent/40 bg-accent/[0.07] text-accent' : 'border-border bg-surface text-fg hover:text-accent'}`}>
                <FlipVertical2 className="size-3.5" /> Upside down
              </button>
            </div>
            <p className="text-xs text-muted">
              {o.rotate ? `Rotated ${o.rotate}° clockwise.` : 'No rotation.'} Phone photos are auto-straightened from their orientation tag first.
            </p>
          </div>
          <Advanced>
            <ChoiceGroup
              label="Save as"
              value={o.format}
              onChange={(v) => s.set('format', v)}
              columns={4}
              options={[
                { value: 'same', label: 'Same' },
                { value: 'jpeg', label: 'JPG' },
                { value: 'png', label: 'PNG' },
                { value: 'webp', label: 'WebP', disabled: !enc.webp },
              ]}
            />
            <QualitySlider value={o.quality} onChange={(v) => s.set('quality', v)} format={o.format} />
            {o.format === 'jpeg' && <BackgroundField value={o.background} onChange={(v) => s.set('background', v)} />}
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Images → PDF ================================ */

const PAGE_LABEL: Record<PageSizeName, string> = { a4: 'A4', letter: 'US Letter', legal: 'US Legal', a3: 'A3', a5: 'A5' };
const I2P_DEFAULTS: ImagesToPdfOptions = { pageSize: 'a4', orientation: 'auto', margin: 10, quality: 100 };
const I2P_PRESETS: PresetDef<ImagesToPdfOptions>[] = [
  { id: 'a4', title: 'A4 document', outcome: 'A4 pages, 10 mm margin · full quality', values: { pageSize: 'a4', margin: 10, orientation: 'auto' } },
  { id: 'fit', title: 'Fit to image', outcome: 'Page = image size, no borders', values: { pageSize: 'fit', margin: 0 } },
  { id: 'letter', title: 'US Letter', outcome: 'Letter pages, 10 mm margin', values: { pageSize: 'letter', margin: 10, orientation: 'auto' } },
  { id: 'email', title: 'Smaller file', outcome: 'A4 · JPG 70% · lower quality, easy to email', values: { pageSize: 'a4', margin: 10, quality: 70 } },
];

export function ImagesToPdfTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('jpg-to-pdf', I2P_DEFAULTS, I2P_PRESETS);
  const o = s.opts;
  return (
    <Workspace
      mode="combine"
      task={TASK_BY_SLUG['jpg-to-pdf']}
      takeInitial={takeInitial}
      dropHint={IMG_HINT}
      inspect={inspectImage}
      optionsKey={JSON.stringify(o)}
      actionLabel={(n) => `Create PDF from ${n} image${n > 1 ? 's' : ''}`}
      combine={async (files, p) => ({
        name: files.length === 1 ? withExtension(files[0].name, 'pdf') : 'images.pdf',
        blob: await imagesToPdf(files, o, p),
      })}
      settings={
        <>
          <PresetCards presets={I2P_PRESETS} value={s.preset} onChange={s.selectPreset} custom={{ outcome: 'Your page size, margins and quality' }} />
          <Advanced>
            <Field label="Page size">
              <Select value={o.pageSize} onChange={(e) => s.set('pageSize', e.target.value as ImagesToPdfOptions['pageSize'])}>
                <option value="fit">Fit to image</option>
                {(Object.keys(PAGE_SIZES) as PageSizeName[]).map((k) => (
                  <option key={k} value={k}>
                    {PAGE_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Field>
            {o.pageSize !== 'fit' && (
              <ChoiceGroup
                label="Orientation"
                value={o.orientation}
                onChange={(v) => s.set('orientation', v)}
                options={[
                  { value: 'auto', label: 'Auto', hint: 'per image' },
                  { value: 'portrait', label: 'Portrait' },
                  { value: 'landscape', label: 'Landscape' },
                ]}
              />
            )}
            <RangeField label="Margin" min={0} max={30} value={o.margin} onChange={(v) => s.set('margin', v)} display={`${o.margin} mm`} />
            <RangeField
              label="Image quality"
              min={30}
              max={100}
              value={o.quality}
              onChange={(v) => s.set('quality', v)}
              display={`${o.quality}%`}
              hint="Photos are stored as JPG at this quality; images with transparency stay lossless. Very large images are capped at 4000 px."
            />
          </Advanced>
        </>
      }
    />
  );
}

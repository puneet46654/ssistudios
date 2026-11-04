'use client';

import { useCallback, useState } from 'react';
import { Info } from 'lucide-react';
import { Field, Input, Select } from '@/components/ui/input';
import { formatBytes } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle } from '../shared/controls';
import { errorMessage, type Job } from '../shared/useJobs';
import { TASK_BY_SLUG } from '../tasks';
import {
  compressPdf,
  convertSheet,
  mergePdfs,
  pdfPageCount,
  pdfToImages,
  pdfToText,
  splitPdf,
  textToPdf,
  PAGE_SIZES,
  type CompressOptions,
  type PageSizeName,
  type PdfToImagesOptions,
  type SheetFormat,
  type SplitMode,
  type TextPdfOptions,
} from '../docs/docTools';
import { Workspace } from '../workspace/Workspace';
import { Advanced, PresetCards, Summary, TargetSize } from '../workspace/parts';
import { targetBytes, useTaskSettings, type PresetDef } from '../workspace/useTaskSettings';

const PDF_HINT = 'PDF files · password-protected PDFs need the password removed first';
const BIG_PDF = 200 * 1024 * 1024;
const inspectPdf = (f: File) => (f.size > BIG_PDF ? { warning: 'Very large PDF — this may be slow and use a lot of memory.' } : undefined);
const PAGE_LABEL: Record<PageSizeName, string> = { a4: 'A4', letter: 'US Letter', legal: 'US Legal', a3: 'A3', a5: 'A5' };

/** Page counts for PDF rows (shown in the list and used for hints). */
function usePageCounts() {
  const [all, setCounts] = useState<Record<string, number | 'error'>>({});
  const [ids, setIds] = useState<string[]>([]);
  const onJobsChange = useCallback((jobs: Job[]) => setIds(jobs.filter((j) => !j.rejected).map((j) => j.id)), []);
  const counts = Object.fromEntries(ids.filter((id) => id in all).map((id) => [id, all[id]]));
  const onFilesAdded = useCallback((jobs: Job[]) => {
    for (const j of jobs) {
      pdfPageCount(j.file)
        .then((n) => setCounts((c) => ({ ...c, [j.id]: n })))
        .catch(() => setCounts((c) => ({ ...c, [j.id]: 'error' })));
    }
  }, []);
  const rowMeta = (job: Job) => {
    const c = counts[job.id];
    if (c === undefined) return 'counting pages…';
    if (c === 'error') return 'can’t read pages';
    return `${c} page${c === 1 ? '' : 's'}`;
  };
  return { counts, onFilesAdded, onJobsChange, rowMeta };
}

/* ================================ Compress PDF ================================ */

const COMPRESS_DEFAULTS: CompressOptions = { mode: 'lossless', dpi: 120, quality: 70, stripMetadata: true };
const COMPRESS_PRESETS: PresetDef<CompressOptions>[] = [
  { id: 'recommended', title: 'Recommended', badge: 'lossless', outcome: 'No quality loss · text stays selectable · modest savings', values: { mode: 'lossless', stripMetadata: true }, target: null },
  { id: 'strong', title: 'Strong', outcome: 'Pages become images (120 dpi) · much smaller · text not selectable', values: { mode: 'rasterize', dpi: 120, quality: 70 }, target: null },
  { id: 'smallest', title: 'Smallest', outcome: '72 dpi images · smallest · fine on screen, blurry in print', values: { mode: 'rasterize', dpi: 72, quality: 50 }, target: null },
];
/** Tried in order until the file fits. */
const LADDER: [number, number][] = [
  [150, 80],
  [120, 70],
  [100, 60],
  [84, 50],
  [72, 45],
  [60, 35],
];

export function CompressPdfTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('compress-pdf', COMPRESS_DEFAULTS, COMPRESS_PRESETS, { defaultTarget: { enabled: false, value: 2, unit: 'MB' } });
  const o = s.opts;
  const target = targetBytes(s.target);
  const pages = usePageCounts();
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['compress-pdf']}
      takeInitial={takeInitial}
      dropHint={`${PDF_HINT} · results are never larger than the original`}
      inspect={inspectPdf}
      optionsKey={JSON.stringify([o, target])}
      verb="Compress"
      noun={['PDF', 'PDFs']}
      zipName="compressed-pdfs"
      onFilesAdded={pages.onFilesAdded}
      onJobsChange={pages.onJobsChange}
      rowMeta={pages.rowMeta}
      process={async (job, ctx) => {
        if (!target) {
          const { out, saved } = await compressPdf(job.file, o, ctx.progress);
          if (!saved) ctx.warn(o.mode === 'lossless' ? 'Already optimised — no lossless savings. Try “Strong” for scans and photo-heavy PDFs.' : 'Couldn’t make it smaller with these settings.');
          return [out];
        }
        // Fit under a size: lossless first, then progressively stronger downsampling.
        const first = await compressPdf(job.file, { ...o, mode: 'lossless' }, (p) => ctx.progress(p * 0.15));
        if (first.out.blob.size <= target) return [first.out];
        let best = first.out;
        for (let i = 0; i < LADDER.length; i++) {
          if (ctx.isCancelled()) break;
          const [dpi, quality] = LADDER[i];
          const lo = 15 + (i * 85) / LADDER.length;
          const span = 85 / LADDER.length;
          const r = await compressPdf(job.file, { ...o, mode: 'rasterize', dpi, quality }, (p) => ctx.progress(lo + (p / 100) * span));
          if (r.out.blob.size < best.blob.size) best = r.out;
          if (r.out.blob.size <= target) {
            ctx.warn(`Pages converted to ${dpi} dpi images to fit under ${formatBytes(target)} — text is no longer selectable.`);
            return [r.out];
          }
        }
        ctx.warn(`Couldn’t get under ${formatBytes(target)}; this is the smallest version. Split the PDF or remove pages.`);
        return [best];
      }}
      settings={
        <>
          <PresetCards presets={COMPRESS_PRESETS} value={s.preset} onChange={s.selectPreset} columns={1} custom={{ outcome: 'Choose method, resolution and quality' }} />
          <TargetSize
            value={s.target}
            onChange={s.setTarget}
            examples={[
              { label: '1 MB', value: 1, unit: 'MB' },
              { label: '2 MB', value: 2, unit: 'MB' },
              { label: '5 MB', value: 5, unit: 'MB' },
              { label: '10 MB', value: 10, unit: 'MB' },
            ]}
            hint="Tries lossless first; only if that’s not enough are pages turned into images, step by step."
          />
          <Advanced>
            <ChoiceGroup
              label="Method"
              value={o.mode}
              onChange={(v) => s.set('mode', v)}
              columns={2}
              options={[
                { value: 'lossless', label: 'Optimise', hint: 'no quality loss' },
                { value: 'rasterize', label: 'Pages → images', hint: 'strong, lossy' },
              ]}
            />
            {o.mode === 'lossless' ? (
              <Toggle checked={o.stripMetadata} onChange={(v) => s.set('stripMetadata', v)} label="Remove document info" hint="Title, author, software and XMP metadata." />
            ) : (
              <>
                <ChoiceGroup
                  label="Resolution"
                  value={String(o.dpi) as '72' | '96' | '120' | '150'}
                  onChange={(v) => s.set('dpi', Number(v))}
                  columns={4}
                  options={[
                    { value: '72', label: '72', hint: 'smallest' },
                    { value: '96', label: '96', hint: 'screen' },
                    { value: '120', label: '120' },
                    { value: '150', label: '150', hint: 'clearer' },
                  ]}
                />
                <RangeField label="Image quality" min={20} max={100} value={o.quality} onChange={(v) => s.set('quality', v)} display={`${o.quality}%`} />
                <Note tone="warning" icon={<Info />}>
                  Text won’t be selectable or searchable afterwards. Best for scans and photo-heavy PDFs.
                </Note>
              </>
            )}
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Merge ================================ */

export function MergePdfTask({ takeInitial }: { takeInitial: () => File[] }) {
  const pages = usePageCounts();
  return (
    <Workspace
      mode="combine"
      task={TASK_BY_SLUG['merge-pdf']}
      takeInitial={takeInitial}
      dropHint={PDF_HINT}
      inspect={inspectPdf}
      optionsKey="merge"
      minFiles={2}
      onFilesAdded={pages.onFilesAdded}
      onJobsChange={pages.onJobsChange}
      rowMeta={pages.rowMeta}
      actionLabel={(n) => `Merge ${n} PDFs`}
      combine={async (files, p) => ({ name: 'merged.pdf', blob: await mergePdfs(files, p) })}
      settings={
        <>
          <Summary>
            {(() => {
              const vals = Object.values(pages.counts).filter((c): c is number => typeof c === 'number');
              return vals.length ? `${vals.reduce((a, b) => a + b, 0)} pages in total, joined top to bottom.` : 'Add two or more PDFs, then set their order.';
            })()}
          </Summary>
          <Note icon={<Info />}>Pages are copied exactly — no quality change. Bookmarks and fillable form fields may not carry over.</Note>
        </>
      }
    />
  );
}

/* ================================ Split / extract ================================ */

interface SplitOpts {
  mode: SplitMode;
  ranges: string;
}
const SPLIT_DEFAULTS: SplitOpts = { mode: 'extract', ranges: '' };

export function SplitPdfTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('split-pdf', SPLIT_DEFAULTS);
  const o = s.opts;
  const pages = usePageCounts();
  const known = Object.values(pages.counts).filter((c): c is number => typeof c === 'number');
  const single = known.length === 1 ? known[0] : null;
  const examples = [
    { label: 'Pages 1–3', v: '1-3' },
    { label: '1, 3, 5', v: '1, 3, 5' },
    { label: 'Page 2 to end', v: '2-' },
    ...(single ? [{ label: `Last page (${single})`, v: String(single) }] : []),
  ];
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['split-pdf']}
      takeInitial={takeInitial}
      dropHint={PDF_HINT}
      inspect={inspectPdf}
      optionsKey={JSON.stringify(o)}
      verb={o.mode === 'extract' ? 'Extract pages from' : 'Split'}
      noun={['PDF', 'PDFs']}
      zipName="split-pdfs"
      onFilesAdded={pages.onFilesAdded}
      onJobsChange={pages.onJobsChange}
      rowMeta={pages.rowMeta}
      validate={() => (o.mode !== 'every' && !o.ranges.trim() ? 'Enter the pages to use, e.g. 1-3, 5' : undefined)}
      process={(job, ctx) => splitPdf(job.file, o.mode, o.ranges, ctx.progress)}
      settings={
        <>
          <ChoiceGroup
            label="What do you need?"
            value={o.mode}
            onChange={(v) => s.set('mode', v)}
            options={[
              { value: 'extract', label: 'Extract', hint: 'pages → 1 PDF' },
              { value: 'ranges', label: 'Split', hint: 'a PDF per range' },
              { value: 'every', label: 'Every page', hint: 'a PDF per page' },
            ]}
          />
          {o.mode !== 'every' ? (
            <Field
              label="Pages"
              hint={
                o.mode === 'extract'
                  ? 'These pages are combined into one new PDF, in the order you type them.'
                  : 'Each comma-separated part becomes its own PDF, e.g. “1-3, 4-6”.'
              }
            >
              <Input value={o.ranges} onChange={(e) => s.set('ranges', e.target.value)} placeholder={single ? `1–${single}, e.g. 1-3, 5` : 'e.g. 1-3, 5, 8-'} />
            </Field>
          ) : (
            <Summary>{single ? `Creates ${single} single-page PDFs (downloaded as a ZIP).` : 'Each page becomes its own PDF (downloaded as a ZIP).'}</Summary>
          )}
          {o.mode !== 'every' && (
            <div className="flex flex-wrap gap-1.5">
              {examples.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => s.set('ranges', ex.v)}
                  className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent/30 hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          )}
          {single !== null && <p className="text-xs text-muted">This PDF has {single} page{single === 1 ? '' : 's'}.</p>}
          <p className="text-xs text-muted">Pages are copied exactly — no quality change.</p>
        </>
      }
    />
  );
}

/* ================================ PDF → images ================================ */

const P2I_DEFAULTS: PdfToImagesOptions = { format: 'jpeg', dpi: 300, quality: 100, pages: '' };
const P2I_PRESETS: PresetDef<PdfToImagesOptions>[] = [
  { id: 'jpg', title: 'JPG · high quality', outcome: '300 dpi · 100% · for slides and sharing', values: { format: 'jpeg', dpi: 300, quality: 100 } },
  { id: 'png', title: 'PNG · lossless', outcome: '300 dpi · sharpest text, larger files', values: { format: 'png', dpi: 300 } },
  { id: 'small', title: 'Smaller JPG', outcome: '150 dpi · 85% · lower quality, quick to send', values: { format: 'jpeg', dpi: 150, quality: 85 } },
];

export function PdfToImageTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('pdf-to-jpg', P2I_DEFAULTS, P2I_PRESETS);
  const o = s.opts;
  const pages = usePageCounts();
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['pdf-to-jpg']}
      takeInitial={takeInitial}
      dropHint={`${PDF_HINT} · several pages download as a ZIP`}
      inspect={inspectPdf}
      optionsKey={JSON.stringify(o)}
      verb="Convert"
      noun={['PDF', 'PDFs']}
      zipName="pdf-pages"
      onFilesAdded={pages.onFilesAdded}
      onJobsChange={pages.onJobsChange}
      rowMeta={pages.rowMeta}
      process={(job, ctx) => pdfToImages(job.file, o, ctx.progress)}
      settings={
        <>
          <PresetCards presets={P2I_PRESETS} value={s.preset} onChange={s.selectPreset} columns={1} custom={{ outcome: `${s.custom.format.toUpperCase()} · ${s.custom.dpi} dpi${s.custom.format !== 'png' ? ` · ${s.custom.quality}%` : ''}` }} />
          <Field label="Pages" hint="Leave empty for all pages, or e.g. 1-3, 5, 8-">
            <Input value={o.pages} onChange={(e) => s.set('pages', e.target.value)} placeholder="All pages" />
          </Field>
          <Advanced>
            <ChoiceGroup
              label="Format"
              value={o.format}
              onChange={(v) => s.set('format', v)}
              options={[
                { value: 'jpeg', label: 'JPG' },
                { value: 'png', label: 'PNG' },
                { value: 'webp', label: 'WebP' },
              ]}
            />
            <ChoiceGroup
              label="Resolution"
              value={String(o.dpi) as '72' | '150' | '200' | '300'}
              onChange={(v) => s.set('dpi', Number(v))}
              columns={4}
              options={[
                { value: '72', label: '72', hint: 'screen' },
                { value: '150', label: '150', hint: 'standard' },
                { value: '200', label: '200', hint: 'sharp' },
                { value: '300', label: '300', hint: 'print' },
              ]}
            />
            {o.format !== 'png' && <RangeField label="Quality" min={30} max={100} value={o.quality} onChange={(v) => s.set('quality', v)} display={`${o.quality}%`} />}
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ PDF → text ================================ */

export function PdfToTextTask({ takeInitial }: { takeInitial: () => File[] }) {
  const pages = usePageCounts();
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['pdf-to-text']}
      takeInitial={takeInitial}
      dropHint="Text-based PDFs · scanned pages have no text to extract"
      inspect={inspectPdf}
      optionsKey="pdf2txt"
      verb="Extract text from"
      noun={['PDF', 'PDFs']}
      zipName="pdf-text"
      onFilesAdded={pages.onFilesAdded}
      onJobsChange={pages.onJobsChange}
      rowMeta={pages.rowMeta}
      process={async (job, ctx) => {
        const { out, empty } = await pdfToText(job.file, ctx.progress);
        if (empty) ctx.warn('No text found — this looks like a scanned PDF. Text recognition (OCR) isn’t available in the browser.');
        return [out];
      }}
      settings={
        <Note icon={<Info />}>
          You get a .txt file with page markers. Layout, images and table structure aren’t kept. For scans, use a desktop OCR tool.
        </Note>
      }
    />
  );
}

/* ================================ Excel ↔ CSV ================================ */

type SheetTarget = SheetFormat | 'auto';
interface SheetOpts {
  to: SheetTarget;
  all: boolean;
}
const SHEET_DEFAULTS: SheetOpts = { to: 'auto', all: true };
const SHEET_CARDS: PresetDef<SheetOpts>[] = [
  { id: 'auto', title: 'Automatic', outcome: 'Excel → CSV, CSV → Excel', values: { to: 'auto' } },
  { id: 'csv', title: 'CSV', outcome: 'For imports and other systems', values: { to: 'csv' } },
  { id: 'xlsx', title: 'Excel (XLSX)', outcome: 'Opens in Excel with columns', values: { to: 'xlsx' } },
  { id: 'json', title: 'JSON', outcome: 'For developers / APIs', values: { to: 'json' } },
];
const resolveSheet = (to: SheetTarget, f: File): SheetFormat => (to !== 'auto' ? to : /\.(csv|tsv|txt|json)$/i.test(f.name) ? 'xlsx' : 'csv');

export function ExcelCsvTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('excel-to-csv', SHEET_DEFAULTS);
  const o = s.opts;
  const multi = o.to === 'csv' || o.to === 'tsv' || o.to === 'html' || o.to === 'auto';
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['excel-to-csv']}
      takeInitial={takeInitial}
      dropHint="XLSX, XLS, ODS, CSV, TSV or JSON"
      optionsKey={JSON.stringify(o)}
      verb="Convert"
      noun={['file', 'files']}
      zipName="spreadsheets"
      process={(job) => convertSheet(job.file, resolveSheet(o.to, job.file), o.all)}
      settings={
        <>
          <PresetCards label="Convert to" presets={SHEET_CARDS} value={SHEET_CARDS.some((c) => c.id === o.to) ? o.to : ''} onChange={(id) => s.set('to', id as SheetTarget)} />
          <Toggle
            checked={o.all}
            onChange={(v) => s.set('all', v)}
            label="Include all sheets"
            hint={multi ? 'CSV holds one sheet, so each sheet becomes its own file (ZIP).' : o.to === 'json' ? 'Several sheets become one object keyed by sheet name.' : 'Off = first sheet only.'}
          />
          <Advanced label="More formats">
            <ChoiceGroup
              label="Other formats"
              value={(['tsv', 'ods', 'html'] as string[]).includes(o.to) ? (o.to as 'tsv' | 'ods' | 'html') : ('' as 'tsv')}
              onChange={(v) => s.set('to', v)}
              options={[
                { value: 'tsv', label: 'TSV' },
                { value: 'ods', label: 'ODS', hint: 'LibreOffice' },
                { value: 'html', label: 'HTML table' },
              ]}
            />
          </Advanced>
          <Note icon={<Info />}>Values and sheets convert. Formatting, charts and formulas become plain values in CSV/JSON. CSV is saved as UTF-8 so ₹ and accented names open correctly in Excel.</Note>
        </>
      }
    />
  );
}

/* ================================ Text → PDF ================================ */

const TXT_DEFAULTS: TextPdfOptions = { pageSize: 'a4', orientation: 'portrait', font: 'helvetica', fontSize: 11, margin: 20, markdown: 'auto' };

export function TextToPdfTask({ takeInitial }: { takeInitial: () => File[] }) {
  const s = useTaskSettings('text-to-pdf', TXT_DEFAULTS);
  const o = s.opts;
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['text-to-pdf']}
      takeInitial={takeInitial}
      dropHint="TXT, Markdown (.md) or HTML"
      optionsKey={JSON.stringify(o)}
      verb="Convert"
      noun={['file', 'files']}
      zipName="text-pdfs"
      process={async (job, ctx) => {
        try {
          const { out, nonLatin } = await textToPdf(job.file, o);
          if (nonLatin) ctx.warn('Contains characters outside Latin script (e.g. Hindi), which standard PDF fonts can’t show — they may appear garbled.');
          return [out];
        } catch (e) {
          throw new Error(errorMessage(e));
        }
      }}
      settings={
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Page size">
              <Select value={o.pageSize} onChange={(e) => s.set('pageSize', e.target.value as PageSizeName)}>
                {(Object.keys(PAGE_SIZES) as PageSizeName[]).map((k) => (
                  <option key={k} value={k}>
                    {PAGE_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Orientation">
              <Select value={o.orientation} onChange={(e) => s.set('orientation', e.target.value as TextPdfOptions['orientation'])}>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </Select>
            </Field>
          </div>
          <ChoiceGroup
            label="Font"
            value={o.font}
            onChange={(v) => s.set('font', v)}
            options={[
              { value: 'helvetica', label: 'Sans' },
              { value: 'times', label: 'Serif' },
              { value: 'courier', label: 'Mono' },
            ]}
          />
          <Advanced>
            <RangeField label="Font size" min={8} max={20} value={o.fontSize} onChange={(v) => s.set('fontSize', v)} display={`${o.fontSize} pt`} />
            <RangeField label="Margin" min={5} max={40} value={o.margin} onChange={(v) => s.set('margin', v)} display={`${o.margin} mm`} />
            <ChoiceGroup
              label="Markdown formatting"
              value={o.markdown}
              onChange={(v) => s.set('markdown', v)}
              options={[
                { value: 'auto', label: 'Auto', hint: '.md files' },
                { value: 'on', label: 'Always' },
                { value: 'off', label: 'Off' },
              ]}
            />
          </Advanced>
          <Note icon={<Info />}>Standard PDF fonts cover Latin characters only; Hindi and other scripts won’t display correctly.</Note>
        </>
      }
    />
  );
}

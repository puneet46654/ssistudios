'use client';

import { useState } from 'react';
import {
  Combine,
  FileImage,
  FileSpreadsheet,
  FileText,
  Images,
  Info,
  Minimize2,
  Scissors,
  Type,
} from 'lucide-react';
import { Field, Input, Select } from '@/components/ui/input';
import { cn, formatBytes } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle } from '../shared/controls';
import { BatchTool, CombineTool } from './ToolShell';
import {
  compressPdf,
  convertSheet,
  imagesToPdf,
  mergePdfs,
  pdfToImages,
  pdfToText,
  splitPdf,
  textToPdf,
  type CompressOptions,
  type ImagesToPdfOptions,
  type PageSizeName,
  type PdfToImagesOptions,
  type SheetFormat,
  type SplitMode,
  type TextPdfOptions,
} from './docTools';
import { DOC_TOOLS, type DocTool } from './toolList';

const PDF_ACCEPT = { 'application/pdf': ['.pdf'] };
const isPdf = (f: File) => (f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? undefined : 'Not a PDF file.');
const isImage = (f: File) =>
  f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|svg|heic|heif|ico)$/i.test(f.name) ? undefined : 'Not an image file.';

const PAGE_SIZE_OPTIONS: { value: PageSizeName; label: string }[] = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'US Letter' },
  { value: 'legal', label: 'US Legal' },
  { value: 'a3', label: 'A3' },
  { value: 'a5', label: 'A5' },
];

/* ------------------------------ tools ------------------------------ */

function ImagesToPdfTool() {
  const [o, setO] = useState<ImagesToPdfOptions>({ pageSize: 'a4', orientation: 'auto', margin: 10, quality: 85 });
  const key = JSON.stringify(o);
  return (
    <CombineTool
      title="Images → PDF"
      description="Each image becomes a page, in the order shown."
      accept={{ 'image/*': ['.heic', '.heif', '.svg', '.avif', '.bmp'] }}
      dropTitle="Drop images here or click to browse"
      dropHint="JPEG, PNG, WebP, AVIF, GIF, BMP, SVG"
      icon={FileImage}
      check={isImage}
      optionsKey={key}
      actionLabel="Create PDF"
      combine={async (files, p) => ({ name: files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') + '.pdf' : 'images.pdf', blob: await imagesToPdf(files, o, p) })}
      settings={
        <>
          <Field label="Page size">
            <Select value={o.pageSize} onChange={(e) => setO({ ...o, pageSize: e.target.value as ImagesToPdfOptions['pageSize'] })}>
              <option value="fit">Fit to image</option>
              {PAGE_SIZE_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          {o.pageSize !== 'fit' && (
            <ChoiceGroup
              label="Orientation"
              value={o.orientation}
              onChange={(v) => setO({ ...o, orientation: v })}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
            />
          )}
          <RangeField label="Margin" min={0} max={30} value={o.margin} onChange={(v) => setO({ ...o, margin: v })} display={`${o.margin} mm`} />
          <RangeField
            label="Image quality"
            min={30}
            max={100}
            value={o.quality}
            onChange={(v) => setO({ ...o, quality: v })}
            display={`${o.quality}%`}
            hint="Opaque images are stored as JPEG; transparent ones stay lossless PNG."
          />
        </>
      }
    />
  );
}

function PdfToImagesTool() {
  const [o, setO] = useState<PdfToImagesOptions>({ format: 'png', dpi: 150, quality: 90, pages: '' });
  const key = JSON.stringify(o);
  return (
    <BatchTool
      title="PDF → Images"
      description="Renders each page in your browser."
      accept={PDF_ACCEPT}
      dropTitle="Drop PDFs here or click to browse"
      dropHint="Each page is saved as an image; multi-page results download as ZIP"
      icon={Images}
      check={isPdf}
      optionsKey={key}
      noun="Convert"
      zipName="pdf-pages"
      process={(job, ctx) => pdfToImages(job.file, o, ctx.progress)}
      settings={
        <>
          <ChoiceGroup
            label="Image format"
            value={o.format}
            onChange={(v) => setO({ ...o, format: v })}
            options={[
              { value: 'png', label: 'PNG' },
              { value: 'jpeg', label: 'JPEG' },
              { value: 'webp', label: 'WebP' },
            ]}
          />
          <ChoiceGroup
            label="Resolution"
            value={String(o.dpi) as '72' | '150' | '200' | '300'}
            onChange={(v) => setO({ ...o, dpi: Number(v) })}
            columns={4}
            options={[
              { value: '72', label: '72', hint: 'screen' },
              { value: '150', label: '150', hint: 'standard' },
              { value: '200', label: '200', hint: 'sharp' },
              { value: '300', label: '300', hint: 'print' },
            ]}
          />
          {o.format !== 'png' && (
            <RangeField label="Quality" min={30} max={100} value={o.quality} onChange={(v) => setO({ ...o, quality: v })} display={`${o.quality}%`} />
          )}
          <Field label="Pages (optional)" hint="Leave empty for all pages, or e.g. 1-3, 5, 8-">
            <Input value={o.pages} onChange={(e) => setO({ ...o, pages: e.target.value })} placeholder="All pages" />
          </Field>
        </>
      }
    />
  );
}

function MergeTool() {
  return (
    <CombineTool
      title="Merge PDFs"
      description="Pages are joined in the order shown."
      accept={PDF_ACCEPT}
      dropTitle="Drop PDFs here or click to browse"
      dropHint="Add two or more PDFs, then arrange their order"
      icon={Combine}
      check={isPdf}
      optionsKey="merge"
      minFiles={2}
      actionLabel="Merge PDFs"
      combine={async (files, p) => ({ name: 'merged.pdf', blob: await mergePdfs(files, p) })}
      settings={<Note icon={<Info />}>Bookmarks and form fields from the source files may not carry over. Password-protected PDFs can’t be merged.</Note>}
    />
  );
}

function SplitTool() {
  const [mode, setMode] = useState<SplitMode>('extract');
  const [ranges, setRanges] = useState('');
  const key = `${mode}|${ranges}`;
  return (
    <BatchTool
      title="Split / Extract pages"
      description="Works on each PDF in the list."
      accept={PDF_ACCEPT}
      dropTitle="Drop PDFs here or click to browse"
      dropHint="Extract selected pages or split into separate files"
      icon={Scissors}
      check={isPdf}
      optionsKey={key}
      noun="Split"
      zipName="split-pdfs"
      validate={() => (mode !== 'every' && !ranges.trim() ? 'Enter the pages or ranges to use, e.g. 1-3, 5' : undefined)}
      process={(job, ctx) => splitPdf(job.file, mode, ranges, ctx.progress)}
      settings={
        <>
          <ChoiceGroup
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'extract', label: 'Extract', hint: 'one PDF' },
              { value: 'ranges', label: 'By range', hint: 'file per range' },
              { value: 'every', label: 'Every page', hint: 'file per page' },
            ]}
          />
          {mode !== 'every' && (
            <Field
              label="Pages"
              hint={mode === 'extract' ? 'Selected pages are combined into one PDF, in this order.' : 'Each comma-separated range becomes its own PDF.'}
            >
              <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="e.g. 1-3, 5, 8-" />
            </Field>
          )}
        </>
      }
    />
  );
}

function CompressTool() {
  const [o, setO] = useState<CompressOptions>({ mode: 'lossless', dpi: 120, quality: 70, stripMetadata: true });
  const key = JSON.stringify(o);
  return (
    <BatchTool
      title="Compress PDF"
      description="Pick lossless optimisation or stronger downsampling."
      accept={PDF_ACCEPT}
      dropTitle="Drop PDFs here or click to browse"
      dropHint="Results never come out larger than the original"
      icon={Minimize2}
      check={isPdf}
      optionsKey={key}
      noun="Compress"
      zipName="compressed-pdfs"
      process={async (job, ctx) => {
        const { out, saved } = await compressPdf(job.file, o, ctx.progress);
        if (!saved) ctx.warn('Already well optimised — no further savings with this mode. Try “Downsample” for scanned PDFs.');
        else ctx.warn(`Saved ${formatBytes(saved)} (${Math.round((saved / job.file.size) * 100)}%).`);
        return [out];
      }}
      settings={
        <>
          <ChoiceGroup
            label="Method"
            value={o.mode}
            onChange={(v) => setO({ ...o, mode: v })}
            columns={2}
            options={[
              { value: 'lossless', label: 'Optimise', hint: 'lossless' },
              { value: 'rasterize', label: 'Downsample', hint: 'strong, lossy' },
            ]}
          />
          {o.mode === 'lossless' ? (
            <>
              <Toggle
                checked={o.stripMetadata}
                onChange={(v) => setO({ ...o, stripMetadata: v })}
                label="Remove metadata"
                hint="Title, author, producer and XMP data."
              />
              <Note icon={<Info />}>Re-saves the file with compressed object streams. Best for text-heavy PDFs; savings vary.</Note>
            </>
          ) : (
            <>
              <ChoiceGroup
                label="Resolution"
                value={String(o.dpi) as '72' | '96' | '120' | '150'}
                onChange={(v) => setO({ ...o, dpi: Number(v) })}
                columns={4}
                options={[
                  { value: '72', label: '72', hint: 'smallest' },
                  { value: '96', label: '96' },
                  { value: '120', label: '120' },
                  { value: '150', label: '150', hint: 'clearer' },
                ]}
              />
              <RangeField label="JPEG quality" min={20} max={95} value={o.quality} onChange={(v) => setO({ ...o, quality: v })} display={`${o.quality}%`} />
              <Note tone="warning" icon={<Info />}>
                Pages are converted to images: text will no longer be selectable or searchable. Ideal for scans and photo-heavy PDFs.
              </Note>
            </>
          )}
        </>
      }
    />
  );
}

function PdfToTextTool() {
  return (
    <BatchTool
      title="PDF → Text"
      description="Extracts the embedded text layer to .txt."
      accept={PDF_ACCEPT}
      dropTitle="Drop PDFs here or click to browse"
      dropHint="Text-based PDFs only — scanned pages have no text layer"
      icon={Type}
      check={isPdf}
      optionsKey="pdf2txt"
      noun="Extract"
      zipName="pdf-text"
      process={async (job, ctx) => {
        const { out, empty } = await pdfToText(job.file, ctx.progress);
        if (empty) ctx.warn('No text found — this looks like a scanned PDF (OCR is not available in the browser).');
        return [out];
      }}
      settings={<Note icon={<Info />}>Layout, images and tables are not preserved; you get plain text with page markers.</Note>}
    />
  );
}

function SheetTool() {
  const [to, setTo] = useState<SheetFormat>('csv');
  const [all, setAll] = useState(true);
  const key = `${to}|${all}`;
  return (
    <BatchTool
      title="Spreadsheet converter"
      description="Convert between Excel, ODS, CSV, TSV, JSON and HTML."
      accept={{
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
        'application/vnd.ms-excel': ['.xls'],
        'application/vnd.oasis.opendocument.spreadsheet': ['.ods'],
        'text/csv': ['.csv'],
        'text/tab-separated-values': ['.tsv'],
        'application/json': ['.json'],
      }}
      dropTitle="Drop spreadsheets here or click to browse"
      dropHint="XLSX, XLS, ODS, CSV, TSV or JSON (array of objects)"
      icon={FileSpreadsheet}
      check={(f) => (/\.(xlsx|xlsm|xls|ods|csv|tsv|json|txt)$/i.test(f.name) ? undefined : 'Unsupported spreadsheet type.')}
      optionsKey={key}
      noun="Convert"
      zipName="spreadsheets"
      process={(job) => convertSheet(job.file, to, all)}
      settings={
        <>
          <ChoiceGroup
            label="Convert to"
            value={to}
            onChange={setTo}
            options={[
              { value: 'xlsx', label: 'XLSX' },
              { value: 'csv', label: 'CSV' },
              { value: 'json', label: 'JSON' },
              { value: 'tsv', label: 'TSV' },
              { value: 'ods', label: 'ODS' },
              { value: 'html', label: 'HTML' },
            ]}
          />
          <Toggle
            checked={all}
            onChange={setAll}
            label="Include all sheets"
            hint={to === 'csv' || to === 'tsv' || to === 'html' ? 'One file per sheet (downloaded as ZIP).' : to === 'json' ? 'Multiple sheets become an object keyed by sheet name.' : 'Off = first sheet only.'}
          />
          <Note icon={<Info />}>Values and sheet structure convert; formatting, charts and formulas are flattened to values in CSV/JSON.</Note>
        </>
      }
    />
  );
}

function TextToPdfTool() {
  const [o, setO] = useState<TextPdfOptions>({ pageSize: 'a4', orientation: 'portrait', font: 'helvetica', fontSize: 11, margin: 20, markdown: 'auto' });
  const key = JSON.stringify(o);
  return (
    <BatchTool
      title="Text → PDF"
      description="Plain text, Markdown or HTML to a clean PDF."
      accept={{ 'text/plain': ['.txt', '.text', '.log'], 'text/markdown': ['.md', '.markdown'], 'text/html': ['.html', '.htm'] }}
      dropTitle="Drop text files here or click to browse"
      dropHint="TXT, MD (Markdown) or HTML"
      icon={FileText}
      check={(f) => (f.type.startsWith('text/') || /\.(txt|text|log|md|markdown|html?)$/i.test(f.name) ? undefined : 'Only text, Markdown or HTML files.')}
      optionsKey={key}
      noun="Convert"
      zipName="text-pdfs"
      process={async (job, ctx) => {
        const { out, nonLatin } = await textToPdf(job.file, o);
        if (nonLatin) ctx.warn('Contains non-Latin characters, which standard PDF fonts can’t display — they may appear garbled.');
        return [out];
      }}
      settings={
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Page size">
              <Select value={o.pageSize} onChange={(e) => setO({ ...o, pageSize: e.target.value as PageSizeName })}>
                {PAGE_SIZE_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Orientation">
              <Select value={o.orientation} onChange={(e) => setO({ ...o, orientation: e.target.value as TextPdfOptions['orientation'] })}>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </Select>
            </Field>
          </div>
          <ChoiceGroup
            label="Font"
            value={o.font}
            onChange={(v) => setO({ ...o, font: v })}
            options={[
              { value: 'helvetica', label: 'Sans' },
              { value: 'times', label: 'Serif' },
              { value: 'courier', label: 'Mono' },
            ]}
          />
          <RangeField label="Font size" min={8} max={20} value={o.fontSize} onChange={(v) => setO({ ...o, fontSize: v })} display={`${o.fontSize} pt`} />
          <RangeField label="Margin" min={5} max={40} value={o.margin} onChange={(v) => setO({ ...o, margin: v })} display={`${o.margin} mm`} />
          <ChoiceGroup
            label="Markdown formatting"
            value={o.markdown}
            onChange={(v) => setO({ ...o, markdown: v })}
            options={[
              { value: 'auto', label: 'Auto', hint: '.md files' },
              { value: 'on', label: 'Always' },
              { value: 'off', label: 'Off' },
            ]}
          />
          <Note icon={<Info />}>Standard PDF fonts cover Latin characters only; other scripts (e.g. Hindi) won’t render correctly.</Note>
        </>
      }
    />
  );
}

/* ------------------------------ container ------------------------------ */

const TOOL_COMPONENTS: Record<DocTool, () => React.JSX.Element> = {
  img2pdf: ImagesToPdfTool,
  pdf2img: PdfToImagesTool,
  merge: MergeTool,
  split: SplitTool,
  compress: CompressTool,
  pdf2txt: PdfToTextTool,
  sheet: SheetTool,
  txt2pdf: TextToPdfTool,
};

export default function DocsConverter({ tool, onToolChange }: { tool: DocTool; onToolChange: (t: DocTool) => void }) {
  // keep visited tools mounted so their file lists survive switching
  const [visited, setVisited] = useState<DocTool[]>([tool]);
  if (!visited.includes(tool)) setVisited([...visited, tool]);
  const shown = visited.includes(tool) ? visited : [...visited, tool];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {DOC_TOOLS.map(({ value, label, icon: Icon, blurb }) => {
          const active = value === tool;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onToolChange(value)}
              aria-pressed={active}
              className={cn(
                'flex min-w-0 items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                active ? 'border-accent/40 bg-accent/[0.07]' : 'border-border bg-surface hover:border-accent/25',
              )}
            >
              <span
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-lg border',
                  active ? 'border-accent/20 bg-surface text-accent' : 'border-border-soft bg-surface-2 text-muted',
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className={cn('block truncate text-[13px] font-medium', active ? 'text-accent' : 'text-fg')}>{label}</span>
                <span className="hidden text-xs leading-snug text-muted min-[420px]:line-clamp-2">{blurb}</span>
              </span>
            </button>
          );
        })}
      </div>
      {shown.map((t) => {
        const C = TOOL_COMPONENTS[t];
        return (
          <div key={t} hidden={t !== tool}>
            <C />
          </div>
        );
      })}
    </div>
  );
}

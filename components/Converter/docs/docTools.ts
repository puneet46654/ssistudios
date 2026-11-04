/** Client-side document operations (pdf-lib, pdf.js, SheetJS, jsPDF). All heavy libs are imported lazily. */
import type { PDFDocument as PDFDocumentT } from 'pdf-lib';
import { canvasToBlob, decodeImage, embedCanvas } from '../image/imageCodec';
import { baseName } from '../shared/download';
import type { OutputFile } from '../shared/useJobs';
import { openPdf, renderPage } from './pdfjs';

type Progress = (pct: number) => void;

export const PAGE_SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
  a3: [841.89, 1190.55],
  a5: [419.53, 595.28],
} as const;
export type PageSizeName = keyof typeof PAGE_SIZES;

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'application/pdf' });

async function loadPdfLib(file: File): Promise<PDFDocumentT> {
  const { PDFDocument } = await import('pdf-lib');
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/encrypt/i.test(msg)) throw new Error(`“${file.name}” is password-protected/encrypted. Remove the protection first.`);
    throw new Error(`“${file.name}” is not a valid or readable PDF.`);
  }
}

/* ------------------------------ Images → PDF ------------------------------ */

export interface ImagesToPdfOptions {
  pageSize: 'fit' | PageSizeName;
  orientation: 'auto' | 'portrait' | 'landscape';
  margin: number; // mm
  quality: number; // 1..100
}

export async function imagesToPdf(files: File[], o: ImagesToPdfOptions, progress: Progress): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const m = (o.margin * 72) / 25.4;
  const MAX = 4000; // px on the long side; keeps PDFs and memory sensible
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    let src;
    try {
      src = await decodeImage(f);
    } catch (e) {
      throw new Error(`${f.name}: ${e instanceof Error ? e.message : 'cannot be decoded'}`);
    }
    const k = Math.min(1, MAX / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(src.width * k));
    c.height = Math.max(1, Math.round(src.height * k));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src.draw, 0, 0, c.width, c.height);
    src.close();
    const img = await embedCanvas(doc, c, o.quality / 100);

    // natural size in pt at 96 dpi
    const iw = (src.width * 72) / 96;
    const ih = (src.height * 72) / 96;
    let pw: number;
    let ph: number;
    if (o.pageSize === 'fit') {
      pw = iw + 2 * m;
      ph = ih + 2 * m;
    } else {
      const [a, b] = PAGE_SIZES[o.pageSize];
      const landscape = o.orientation === 'landscape' || (o.orientation === 'auto' && src.width > src.height);
      pw = landscape ? b : a;
      ph = landscape ? a : b;
    }
    const page = doc.addPage([pw, ph]);
    const aw = Math.max(1, pw - 2 * m);
    const ah = Math.max(1, ph - 2 * m);
    const s = o.pageSize === 'fit' ? 1 : Math.min(aw / iw, ah / ih);
    const dw = iw * s;
    const dh = ih * s;
    page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    progress(((i + 1) / files.length) * 95);
  }
  doc.setCreator('SSi Studios Converter');
  doc.setProducer('SSi Studios Converter');
  return pdfBlob(await doc.save());
}

/* ------------------------------ PDF → Images ------------------------------ */

export interface PdfToImagesOptions {
  format: 'png' | 'jpeg' | 'webp';
  dpi: number;
  quality: number;
  pages: string; // "" = all
}

export async function pdfToImages(file: File, o: PdfToImagesOptions, progress: Progress): Promise<OutputFile[]> {
  const doc = await openPdf(file);
  try {
    const list = o.pages.trim() ? parseRanges(o.pages, doc.numPages).flat() : range(1, doc.numPages);
    const pad = String(doc.numPages).length;
    const out: OutputFile[] = [];
    const mime = `image/${o.format}`;
    const ext = o.format === 'jpeg' ? 'jpg' : o.format;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      const { canvas } = await renderPage(doc, n, o.dpi / 72);
      const blob = await canvasToBlob(canvas, mime, o.format === 'png' ? undefined : o.quality / 100);
      out.push({ name: `${baseName(file.name)}-page-${String(n).padStart(pad, '0')}.${ext}`, blob });
      canvas.width = canvas.height = 0;
      progress(((i + 1) / list.length) * 100);
    }
    return out;
  } finally {
    void doc.destroy();
  }
}

/* ------------------------------ PDF → Text ------------------------------ */

export async function pdfToText(file: File, progress: Progress): Promise<{ out: OutputFile; empty: boolean }> {
  const doc = await openPdf(file);
  try {
    const parts: string[] = [];
    let chars = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of tc.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        }
      }
      if (line) lines.push(line);
      const text = lines.join('\n').replace(/[ \t]+\n/g, '\n').trim();
      chars += text.length;
      parts.push(`--- Page ${n} ---\n${text}`);
      page.cleanup();
      progress((n / doc.numPages) * 100);
    }
    return {
      out: { name: `${baseName(file.name)}.txt`, blob: new Blob([parts.join('\n\n')], { type: 'text/plain;charset=utf-8' }) },
      empty: chars === 0,
    };
  } finally {
    void doc.destroy();
  }
}

/* ------------------------------ Merge ------------------------------ */

export async function mergePdfs(files: File[], progress: Progress): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const src = await loadPdfLib(files[i]);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    progress(((i + 1) / files.length) * 95);
  }
  out.setCreator('SSi Studios Converter');
  out.setProducer('SSi Studios Converter');
  return pdfBlob(await out.save({ useObjectStreams: true }));
}

/* ------------------------------ Split / extract ------------------------------ */

function range(a: number, b: number) {
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
}

/** "1-3, 5, 8-" → [[1,2,3],[5],[8..n]]. Throws on invalid input. */
export function parseRanges(input: string, pageCount: number): number[][] {
  const groups: number[][] = [];
  for (const raw of input.split(/[,;]/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i);
    let a: number;
    let b: number;
    if (m) {
      a = m[1] ? Number(m[1]) : 1;
      b = m[2] ? Number(m[2]) : pageCount;
    } else if (/^\d+$/.test(part)) {
      a = b = Number(part);
    } else {
      throw new Error(`“${part}” isn’t a valid page range. Use e.g. 1-3, 5, 8-`);
    }
    if (a < 1 || b < 1 || a > pageCount || b > pageCount) {
      throw new Error(`Page range “${part}” is outside this document (1–${pageCount}).`);
    }
    groups.push(a <= b ? range(a, b) : range(b, a).reverse());
  }
  if (!groups.length) throw new Error('Enter at least one page or range.');
  return groups;
}

export type SplitMode = 'extract' | 'ranges' | 'every';

export async function splitPdf(file: File, mode: SplitMode, ranges: string, progress: Progress): Promise<OutputFile[]> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await loadPdfLib(file);
  const count = src.getPageCount();
  const base = baseName(file.name);
  let groups: number[][];
  if (mode === 'every') groups = range(1, count).map((n) => [n]);
  else {
    groups = parseRanges(ranges, count);
    if (mode === 'extract') groups = [groups.flat()];
  }
  const out: OutputFile[] = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, g.map((n) => n - 1));
    pages.forEach((p) => doc.addPage(p));
    const label =
      mode === 'extract' ? 'extract' : g.length === 1 ? `page-${g[0]}` : `pages-${g[0]}-${g[g.length - 1]}`;
    out.push({ name: `${base}-${label}.pdf`, blob: pdfBlob(await doc.save({ useObjectStreams: true })) });
    progress(((i + 1) / groups.length) * 100);
  }
  return out;
}

export async function pdfPageCount(file: File): Promise<number> {
  const src = await loadPdfLib(file);
  return src.getPageCount();
}

/* ------------------------------ Compress ------------------------------ */

export interface CompressOptions {
  mode: 'lossless' | 'rasterize';
  dpi: number;
  quality: number;
  stripMetadata: boolean;
}

export async function compressPdf(
  file: File,
  o: CompressOptions,
  progress: Progress,
): Promise<{ out: OutputFile; saved: number }> {
  const { PDFDocument, PDFName } = await import('pdf-lib');
  let bytes: Uint8Array;
  if (o.mode === 'lossless') {
    const doc = await loadPdfLib(file);
    progress(40);
    if (o.stripMetadata) {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
      doc.catalog.delete(PDFName.of('Metadata'));
    }
    bytes = await doc.save({ useObjectStreams: true });
  } else {
    const src = await openPdf(file);
    try {
      const doc = await PDFDocument.create();
      for (let n = 1; n <= src.numPages; n++) {
        const { canvas, widthPt, heightPt } = await renderPage(src, n, o.dpi / 72);
        const img = await embedCanvas(doc, canvas, o.quality / 100, true);
        const page = doc.addPage([widthPt, heightPt]);
        page.drawImage(img, { x: 0, y: 0, width: widthPt, height: heightPt });
        canvas.width = canvas.height = 0;
        progress((n / src.numPages) * 95);
      }
      bytes = await doc.save({ useObjectStreams: true });
    } finally {
      void src.destroy();
    }
  }
  progress(100);
  const original = file.size;
  // never hand back something bigger than the input
  const blob = bytes.length < original ? pdfBlob(bytes) : file.slice(0, file.size, 'application/pdf');
  return { out: { name: `${baseName(file.name)}-compressed.pdf`, blob }, saved: Math.max(0, original - blob.size) };
}

/* ------------------------------ Spreadsheets ------------------------------ */

export type SheetFormat = 'xlsx' | 'csv' | 'tsv' | 'json' | 'ods' | 'html';

export async function convertSheet(file: File, to: SheetFormat, allSheets: boolean): Promise<OutputFile[]> {
  const XLSX = await import('xlsx');
  const name = file.name.toLowerCase();
  let wb: import('xlsx').WorkBook;
  try {
    if (name.endsWith('.json') || file.type === 'application/json') {
      const data: unknown = JSON.parse(await file.text());
      wb = XLSX.utils.book_new();
      const addSheet = (rows: unknown, sheetName: string) => {
        if (!Array.isArray(rows)) throw new Error('JSON must be an array of objects (or an object of such arrays).');
        const ws = rows.length && Array.isArray(rows[0]) ? XLSX.utils.aoa_to_sheet(rows as unknown[][]) : XLSX.utils.json_to_sheet(rows as object[]);
        XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || 'Sheet1');
      };
      if (Array.isArray(data)) addSheet(data, 'Sheet1');
      else if (data && typeof data === 'object') Object.entries(data).forEach(([k, v]) => addSheet(v, k));
      else throw new Error('JSON must be an array of objects.');
    } else if (/\.(csv|tsv|txt)$/.test(name) || file.type.startsWith('text/')) {
      wb = XLSX.read(await file.text(), { type: 'string', raw: false });
    } else {
      wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true });
    }
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('Invalid JSON file.');
    if (e instanceof Error && /JSON/.test(e.message)) throw e;
    throw new Error('Could not read this spreadsheet. Supported: XLSX, XLS, ODS, CSV, TSV, JSON.');
  }
  if (!wb.SheetNames.length) throw new Error('The file contains no sheets.');
  const base = baseName(file.name);
  const sheets = allSheets ? wb.SheetNames : wb.SheetNames.slice(0, 1);

  if (to === 'xlsx' || to === 'ods') {
    const target = allSheets ? wb : { ...wb, SheetNames: sheets };
    const out = XLSX.write(target, { bookType: to, type: 'array' }) as ArrayBuffer;
    const mime = to === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.oasis.opendocument.spreadsheet';
    return [{ name: `${base}.${to}`, blob: new Blob([out], { type: mime }) }];
  }
  if (to === 'json') {
    const rowsOf = (s: string) => XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: null, raw: true });
    const payload = sheets.length === 1 ? rowsOf(sheets[0]) : Object.fromEntries(sheets.map((s) => [s, rowsOf(s)]));
    return [{ name: `${base}.json`, blob: new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }) }];
  }
  const suffix = (s: string) => (sheets.length > 1 ? `-${s.replace(/[\\/:*?"<>|]+/g, '_')}` : '');
  return sheets.map((s) => {
    const ws = wb.Sheets[s];
    if (to === 'html') {
      return { name: `${base}${suffix(s)}.html`, blob: new Blob([XLSX.utils.sheet_to_html(ws)], { type: 'text/html;charset=utf-8' }) };
    }
    const text = XLSX.utils.sheet_to_csv(ws, { FS: to === 'tsv' ? '\t' : ',', blankrows: false });
    // BOM so Excel opens UTF-8 (e.g. ₹, names with accents) correctly
    return { name: `${base}${suffix(s)}.${to}`, blob: new Blob(['﻿', text], { type: to === 'tsv' ? 'text/tab-separated-values' : 'text/csv' }) };
  });
}

/* ------------------------------ Text / Markdown / HTML → PDF ------------------------------ */

export interface TextPdfOptions {
  pageSize: PageSizeName;
  orientation: 'portrait' | 'landscape';
  font: 'helvetica' | 'times' | 'courier';
  fontSize: number;
  margin: number; // mm
  markdown: 'auto' | 'on' | 'off';
}

type Block =
  | { kind: 'h'; level: number; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'li'; text: string; marker: string; indent: number }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'hr' }
  | { kind: 'blank' };

const stripInline = (s: string) =>
  s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~(.+?)~~/g, '$1');

function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let inCode = false;
  let code: string[] = [];
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (inCode) {
        blocks.push({ kind: 'code', text: code.join('\n') });
        code = [];
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      code.push(line);
      continue;
    }
    let m;
    if (!line.trim()) blocks.push({ kind: 'blank' });
    else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) blocks.push({ kind: 'h', level: m[1].length, text: stripInline(m[2]) });
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) blocks.push({ kind: 'hr' });
    else if ((m = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)))
      blocks.push({ kind: 'li', indent: Math.floor(m[1].replace(/\t/g, '  ').length / 2), marker: /\d/.test(m[2]) ? m[2] : '•', text: stripInline(m[3]) });
    else if ((m = line.match(/^>\s?(.*)$/))) blocks.push({ kind: 'quote', text: stripInline(m[1]) });
    else blocks.push({ kind: 'p', text: stripInline(line) });
  }
  if (inCode && code.length) blocks.push({ kind: 'code', text: code.join('\n') });
  return blocks;
}

function htmlToText(html: string) {
  const prepared = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*(p|div|h[1-6]|li|tr|table|section|article|header|footer|blockquote|pre)\s*>/gi, '\n')
    .replace(/<\/\s*t[dh]\s*>/gi, '\t');
  const doc = new DOMParser().parseFromString(prepared, 'text/html');
  doc.querySelectorAll('script,style,noscript').forEach((n) => n.remove());
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Returns the PDF and whether characters outside the standard PDF fonts (Latin-1) were found. */
export async function textToPdf(file: File, o: TextPdfOptions): Promise<{ out: OutputFile; nonLatin: boolean }> {
  const { jsPDF } = await import('jspdf');
  const raw = await file.text();
  const lower = file.name.toLowerCase();
  const isHtml = /\.html?$/.test(lower) || file.type === 'text/html';
  const isMd = o.markdown === 'on' || (o.markdown === 'auto' && /\.(md|markdown|mdown)$/.test(lower));
  const text = isHtml ? htmlToText(raw) : raw;
  const nonLatin = /[^\u0000-ÿ–—‘’“”•…€]/.test(text);

  const doc = new jsPDF({ unit: 'pt', format: o.pageSize, orientation: o.orientation });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = (o.margin * 72) / 25.4;
  const maxW = W - 2 * M;
  let y = M;
  const base = o.fontSize;

  const ensure = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const write = (t: string, { size = base, style = 'normal', font = o.font, indent = 0, gapAfter = 0, color = 20 } = {}) => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    doc.setTextColor(color);
    const lh = size * 1.35;
    const wrapped: string[] = doc.splitTextToSize(t || ' ', maxW - indent);
    for (const l of wrapped) {
      ensure(lh);
      doc.text(l, M + indent, y + size);
      y += lh;
    }
    y += gapAfter;
  };

  const blocks: Block[] = isMd ? parseMarkdown(text) : text.replace(/\r\n?/g, '\n').split('\n').map((l) => (l.trim() ? { kind: 'p' as const, text: l.replace(/\t/g, '    ') } : { kind: 'blank' as const }));

  for (const b of blocks) {
    switch (b.kind) {
      case 'blank':
        y += base * 0.6;
        break;
      case 'h': {
        const size = base * [2, 1.6, 1.3, 1.15, 1.05, 1][b.level - 1];
        y += size * 0.4;
        write(b.text, { size, style: 'bold', gapAfter: size * 0.25, color: 15 });
        break;
      }
      case 'p':
        write(b.text);
        break;
      case 'li': {
        const ind = 14 + b.indent * 14;
        doc.setFont(o.font, 'normal');
        doc.setFontSize(base);
        ensure(base * 1.35);
        doc.text(b.marker, M + ind - 12, y + base);
        write(b.text, { indent: ind });
        break;
      }
      case 'quote':
        write(b.text, { style: 'italic', indent: 14, color: 90 });
        break;
      case 'code':
        y += base * 0.3;
        for (const l of b.text.split('\n')) write(l.replace(/\t/g, '    '), { font: 'courier', size: base * 0.9, indent: 8, color: 50 });
        y += base * 0.3;
        break;
      case 'hr':
        ensure(base);
        y += base * 0.5;
        doc.setDrawColor(200);
        doc.line(M, y, W - M, y);
        y += base * 0.5;
        break;
    }
  }
  const out = doc.output('arraybuffer');
  return { out: { name: `${baseName(file.name)}.pdf`, blob: new Blob([out], { type: 'application/pdf' }) }, nonLatin };
}

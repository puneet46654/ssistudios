// Certificate PDF generation (pdf-lib + fontkit) driven by TemplateConfig, plus ZIP packaging.
// pdf-lib + fontkit are loaded on demand (first generation), keeping them out of the initial page bundle.
import type { PDFFont } from 'pdf-lib';
import {
  FONTS,
  fontsUsed,
  hexToRgb01,
  layoutText,
  resolveFieldText,
  type CertificateRecord,
  type FontId,
  type TemplateConfig,
} from './templates';
import { safeFilename } from './types';

type Bytes = ArrayBuffer | Uint8Array;

export interface PdfAssets {
  template: Bytes;
  fonts: Partial<Record<FontId, Bytes>>;
}

/** Pure: render one certificate from a template config and pre-loaded bytes. Works in browser and Node. */
let pdfLibs: Promise<[typeof import('pdf-lib'), typeof import('@pdf-lib/fontkit')]> | null = null;
const loadPdfLibs = () => (pdfLibs ??= Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit')]));

export async function renderCertificate(record: CertificateRecord, cfg: TemplateConfig, assets: PdfAssets): Promise<Uint8Array> {
  const [{ PDFDocument, rgb }, fontkitMod] = await loadPdfLibs();
  const fontkit = (fontkitMod as { default?: unknown }).default ?? fontkitMod;
  const pdf = await PDFDocument.load(assets.template);
  pdf.registerFontkit(fontkit as Parameters<typeof pdf.registerFontkit>[0]);
  const page = pdf.getPages()[0];

  const embedded = new Map<FontId, PDFFont>();
  const font = async (id: FontId) => {
    let f = embedded.get(id);
    if (!f) {
      const bytes = assets.fonts[id];
      if (!bytes) throw new Error(`Font not loaded: ${FONTS[id].label}`);
      f = await pdf.embedFont(bytes, { subset: true });
      embedded.set(id, f);
    }
    return f;
  };

  // Boxes first (white-outs sit beneath text), then text in list order.
  for (const f of cfg.fields) {
    if (f.kind !== 'rect' || !f.visible || f.w <= 0 || f.h <= 0) continue;
    page.drawRectangle({ x: f.x, y: f.y, width: f.w, height: f.h, color: rgb(...hexToRgb01(f.color)) });
  }
  for (const f of cfg.fields) {
    if (f.kind !== 'text' || !f.visible) continue;
    const text = resolveFieldText(f, record);
    if (!text) continue;
    const pf = await font(f.font);
    const { size, x } = layoutText(f, (s) => pf.widthOfTextAtSize(text, s));
    page.drawText(text, { x, y: f.y, size, font: pf, color: rgb(...hexToRgb01(f.color)) });
  }

  return pdf.save();
}

export function certificateFilename(cfg: TemplateConfig, rec: CertificateRecord) {
  const base = cfg.filenamePattern
    .replace(/\{(name|hospital|certificateNo|doi)\}/g, (_, k: keyof CertificateRecord) => safeFilename(String(rec[k] ?? ''), ''))
    .replace(/[_\s-]+$/g, '')
    .replace(/^[_\s-]+/g, '');
  return `${safeFilename(base, 'certificate')}.pdf`;
}

// ---------- Browser asset loading (cached for the session) ----------

const cache = new Map<string, Promise<ArrayBuffer>>();

export function fetchBytes(url: string): Promise<ArrayBuffer> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
      return r.arrayBuffer();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export async function loadAssets(cfg: TemplateConfig): Promise<PdfAssets> {
  const ids = fontsUsed(cfg);
  const [template, ...fontBytes] = await Promise.all([fetchBytes(cfg.file), ...ids.map((id) => fetchBytes(FONTS[id].file))]);
  return { template, fonts: Object.fromEntries(ids.map((id, i) => [id, fontBytes[i]])) };
}

export async function generateCertificate(cfg: TemplateConfig, rec: CertificateRecord): Promise<{ blob: Blob; filename: string }> {
  const bytes = await renderCertificate(rec, cfg, await loadAssets(cfg));
  return { blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), filename: certificateFilename(cfg, rec) };
}

/** Generate many certificates into one ZIP. Assets are loaded once; failures are skipped and reported. */
export async function generateZip(
  cfg: TemplateConfig,
  records: CertificateRecord[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; ok: number; failed: string[] }> {
  const [{ default: JSZip }, assets] = await Promise.all([import('jszip'), loadAssets(cfg)]);
  const zip = new JSZip();
  const used = new Set<string>();
  const failed: string[] = [];
  let ok = 0;

  for (let i = 0; i < records.length; i++) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const rec = records[i];
    try {
      const bytes = await renderCertificate(rec, cfg, assets);
      const filename = certificateFilename(cfg, rec);
      let fname = filename;
      for (let n = 2; used.has(fname.toLowerCase()); n++) fname = filename.replace(/\.pdf$/, ` (${n}).pdf`);
      used.add(fname.toLowerCase());
      zip.file(fname, bytes);
      ok++;
    } catch (e) {
      console.error('PDF generation failed for', rec.name, e);
      failed.push(rec.name || rec.certificateNo || `#${i + 1}`);
    }
    onProgress?.(i + 1, records.length);
    if (i % 5 === 4) await new Promise((r) => setTimeout(r, 0)); // let progress paint
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, ok, failed };
}

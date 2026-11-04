// Fast live preview for the template editor.
//
// The template PDF is rendered ONCE to an image (pdf.js with a real worker) and cached,
// in memory and in the browser's Cache Storage keyed by the file's ETag, so later
// visits are instant. Text is then drawn as an SVG layer on top using the same
// font files and the same layout maths (layoutText) as the PDF generator.
// Editing never re-generates or re-renders a PDF, so the page never freezes.
import { loadPdfjs } from '@/lib/pdfjs';
import { FONTS, type FontId } from './templates';

const BG_WIDTH_PX = 1800; // ~2.1x A4-landscape points: crisp when zoomed, small enough to cache
const CACHE_NAME = 'ssi-cert-template-bg-v1';

const memory = new Map<string, Promise<string>>();

async function cacheKey(file: string) {
  try {
    const head = await fetch(file, { method: 'HEAD', cache: 'no-cache' });
    const tag = head.headers.get('etag') || head.headers.get('last-modified') || '';
    return `${location.origin}/__cert-bg__${file}?v=${encodeURIComponent(tag)}&w=${BG_WIDTH_PX}`;
  } catch {
    return `${location.origin}/__cert-bg__${file}?w=${BG_WIDTH_PX}`;
  }
}

async function renderBackground(file: string): Promise<Blob> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await (await fetch(file)).arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: BG_WIDTH_PX / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    page.cleanup();
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode preview image.'))), 'image/jpeg', 0.9),
    );
  } finally {
    doc.destroy().catch(() => {});
  }
}

/** Object URL of the rendered template background (rendered at most once per template version). */
export function templateBackground(file: string): Promise<string> {
  let p = memory.get(file);
  if (!p) {
    p = (async () => {
      const key = await cacheKey(file);
      let cache: Cache | null = null;
      try {
        cache = await caches.open(CACHE_NAME);
        const hit = await cache.match(key);
        if (hit) return URL.createObjectURL(await hit.blob());
      } catch {
        cache = null; // Cache Storage unavailable (private mode / insecure context)
      }
      const blob = await renderBackground(file);
      if (cache) {
        cache.put(key, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => {});
      }
      return URL.createObjectURL(blob);
    })();
    p.catch(() => memory.delete(file));
    memory.set(file, p);
  }
  return p;
}

/** Warm the cache for other templates while the browser is idle. */
export function prefetchBackgrounds(files: string[]) {
  const run = () => files.forEach((f) => templateBackground(f).catch(() => {}));
  if ('requestIdleCallback' in window) (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(run);
  else setTimeout(run, 1500);
}

// ---------- Fonts: the exact TTFs used by the PDF generator ----------

export const previewFontFamily = (id: FontId) => `ssi-cert-${id}`;
const fontLoads = new Map<FontId, Promise<void>>();
const loadedFonts = new Set<FontId>();

export function loadPreviewFont(id: FontId): Promise<void> {
  let p = fontLoads.get(id);
  if (!p) {
    p = (async () => {
      const face = new FontFace(previewFontFamily(id), `url(${FONTS[id].file})`);
      await face.load();
      document.fonts.add(face);
      loadedFonts.add(id);
    })();
    p.catch(() => fontLoads.delete(id));
    fontLoads.set(id, p);
  }
  return p;
}

let measureCtx: CanvasRenderingContext2D | null = null;
const widthCache = new Map<string, number>();

/** Width in points of `text` at `size` pt in the given font (canvas metrics of the same TTF). */
export function measureText(font: FontId, text: string, size: number): number {
  const key = `${font}\u0000${text}`;
  let w100 = widthCache.get(key);
  if (w100 === undefined) {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    if (!measureCtx) return text.length * size * 0.5;
    measureCtx.font = `100px "${previewFontFamily(font)}"`;
    w100 = measureCtx.measureText(text).width;
    if (loadedFonts.has(font)) {
      if (widthCache.size > 5000) widthCache.clear();
      widthCache.set(key, w100);
    }
  }
  return (w100 * size) / 100;
}

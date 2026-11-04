/** Browser-side image decode / transform / encode. No server round-trips. */

export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'avif' | 'bmp' | 'ico' | 'pdf';

export const FORMAT_EXT: Record<ImageFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
  avif: 'avif',
  bmp: 'bmp',
  ico: 'ico',
  pdf: 'pdf',
};

export const LOSSY: ImageFormat[] = ['jpeg', 'webp', 'avif', 'pdf'];

export type ResizeMode = 'none' | 'dimensions' | 'percent';

export interface ImageOptions {
  format: ImageFormat;
  quality: number; // 1..100
  resize: ResizeMode;
  width: number | null;
  height: number | null;
  keepAspect: boolean;
  percent: number;
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  background: string; // used where transparency is not supported (JPEG, BMP)
  icoSizes: number[];
  /** Never let the longest side exceed this (no upscaling). Applied after resize. */
  maxSide?: number | null;
  /** Extra downscale factor (0..1], used by fit-to-size. */
  scale?: number;
}

const MAX_SIDE = 16384;
const MAX_AREA = 16384 * 16384 * 0.5; // keep well under typical canvas memory limits

type Source = { draw: CanvasImageSource; width: number; height: number; close: () => void };

function isHeic(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}
function isTiff(file: File) {
  return /image\/tiff/i.test(file.type) || /\.tiff?$/i.test(file.name);
}

/** Decode with EXIF orientation applied; falls back to <img> (needed for SVG). */
export async function decodeImage(file: File): Promise<Source> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (!isSvg && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { draw: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (!w || !h) {
      // SVG without intrinsic size
      w = 1024;
      h = 1024;
    }
    return { draw: img, width: w, height: h, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    if (isHeic(file)) {
      throw new Error(
        'This browser cannot decode HEIC/HEIF images. Open it in Safari (macOS/iOS), or export it as JPEG from your Photos app first.',
      );
    }
    if (isTiff(file)) throw new Error('TIFF images can only be decoded by Safari. Convert in Safari or export as PNG first.');
    throw new Error('Unsupported or damaged image — the browser could not decode it.');
  }
}

export function targetSize(srcW: number, srcH: number, o: ImageOptions) {
  // dimensions after rotation
  const rotated = o.rotate === 90 || o.rotate === 270;
  const bw = rotated ? srcH : srcW;
  const bh = rotated ? srcW : srcH;
  let w = bw;
  let h = bh;
  if (o.resize === 'percent') {
    const k = Math.max(1, o.percent) / 100;
    w = bw * k;
    h = bh * k;
  } else if (o.resize === 'dimensions') {
    const tw = o.width && o.width > 0 ? o.width : null;
    const th = o.height && o.height > 0 ? o.height : null;
    if (tw && th) {
      if (o.keepAspect) {
        const k = Math.min(tw / bw, th / bh);
        w = bw * k;
        h = bh * k;
      } else {
        w = tw;
        h = th;
      }
    } else if (tw) {
      w = tw;
      h = o.keepAspect ? (bh * tw) / bw : bh;
    } else if (th) {
      h = th;
      w = o.keepAspect ? (bw * th) / bh : bw;
    }
  }
  if (o.maxSide && o.maxSide > 0 && Math.max(w, h) > o.maxSide) {
    const k = o.maxSide / Math.max(w, h);
    w *= k;
    h *= k;
  }
  if (o.scale && o.scale > 0 && o.scale < 1) {
    w *= o.scale;
    h *= o.scale;
  }
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA) {
    throw new Error(`Output size ${w}×${h}px is too large for the browser canvas. Choose a smaller size.`);
  }
  return { w, h };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx };
}

/** Draw source with resize/rotate/flip into a new canvas. */
export function render(src: Source, o: ImageOptions, opaque: boolean) {
  const { w, h } = targetSize(src.width, src.height, o);
  const { c, ctx } = makeCanvas(w, h);
  if (opaque) {
    ctx.fillStyle = o.background || '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  const rotated = o.rotate === 90 || o.rotate === 270;
  const dw = rotated ? h : w;
  const dh = rotated ? w : h;
  ctx.translate(w / 2, h / 2);
  ctx.rotate((o.rotate * Math.PI) / 180);
  ctx.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
  ctx.drawImage(src.draw, -dw / 2, -dh / 2, dw, dh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

export function canvasToBlob(c: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    c.toBlob(
      (b) => {
        if (!b) return reject(new Error('Encoding failed (image may be too large).'));
        if (b.type !== mime) return reject(new Error(`This browser cannot encode ${mime.replace('image/', '').toUpperCase()}.`));
        resolve(b);
      },
      mime,
      quality,
    );
  });
}

/** Which canvas encoders does this browser support? (PNG/JPEG are always available.) */
export async function detectEncoders(): Promise<{ webp: boolean; avif: boolean }> {
  const c = document.createElement('canvas');
  c.width = c.height = 2;
  c.getContext('2d')?.fillRect(0, 0, 2, 2);
  const test = (mime: string) =>
    new Promise<boolean>((r) => {
      try {
        c.toBlob((b) => r(!!b && b.type === mime), mime, 0.8);
      } catch {
        r(false);
      }
    });
  const [webp, avif] = await Promise.all([test('image/webp'), test('image/avif')]);
  return { webp, avif };
}

/** 24-bit BMP (bottom-up, BGR). */
function encodeBmp(c: HTMLCanvasElement): Blob {
  const ctx = c.getContext('2d')!;
  const { width: w, height: h } = c;
  const data = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + rowSize * h;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint8(0, 0x42);
  v.setUint8(1, 0x4d);
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, rowSize * h, true);
  v.setInt32(38, 2835, true); // 72 dpi
  v.setInt32(42, 2835, true);
  const out = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    const row = 54 + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = row + x * 3;
      out[o] = data[i + 2];
      out[o + 1] = data[i + 1];
      out[o + 2] = data[i];
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/** Multi-resolution ICO with PNG-compressed entries (supported by Windows Vista+ and all browsers). */
async function encodeIco(rendered: HTMLCanvasElement, sizes: number[]): Promise<Blob> {
  const list = [...new Set(sizes)].filter((s) => s >= 16 && s <= 256).sort((a, b) => a - b);
  if (!list.length) throw new Error('Pick at least one icon size.');
  const pngs: Uint8Array[] = [];
  for (const s of list) {
    const { c, ctx } = makeCanvas(s, s);
    // contain, centred, transparent padding
    const k = Math.min(s / rendered.width, s / rendered.height);
    const dw = rendered.width * k;
    const dh = rendered.height * k;
    ctx.drawImage(rendered, (s - dw) / 2, (s - dh) / 2, dw, dh);
    pngs.push(new Uint8Array(await (await canvasToBlob(c, 'image/png')).arrayBuffer()));
  }
  const headerSize = 6 + 16 * list.length;
  const total = headerSize + pngs.reduce((a, p) => a + p.length, 0);
  const buf = new Uint8Array(total);
  const v = new DataView(buf.buffer);
  v.setUint16(0, 0, true);
  v.setUint16(2, 1, true);
  v.setUint16(4, list.length, true);
  let offset = headerSize;
  list.forEach((s, i) => {
    const e = 6 + i * 16;
    v.setUint8(e, s >= 256 ? 0 : s);
    v.setUint8(e + 1, s >= 256 ? 0 : s);
    v.setUint8(e + 2, 0);
    v.setUint8(e + 3, 0);
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, pngs[i].length, true);
    v.setUint32(e + 12, offset, true);
    buf.set(pngs[i], offset);
    offset += pngs[i].length;
  });
  return new Blob([buf], { type: 'image/x-icon' });
}

/** Does the canvas contain any non-opaque pixel? (sampled for speed on big images) */
function hasAlpha(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!;
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  const stride = (c.width * c.height > 4_000_000 ? 4 : 1) * 4; // every pixel, or every 4th on huge images
  for (let i = 3; i < data.length; i += stride) {
    if (data[i] < 255) return true;
  }
  return false;
}

/** Embed a canvas into a pdf-lib document — JPEG when opaque (small), PNG when it has transparency. */
export async function embedCanvas(doc: import('pdf-lib').PDFDocument, c: HTMLCanvasElement, quality: number, preferJpeg = false) {
  const useJpeg = preferJpeg || !hasAlpha(c);
  const blob = useJpeg ? await canvasToBlob(c, 'image/jpeg', quality) : await canvasToBlob(c, 'image/png');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return useJpeg ? doc.embedJpg(bytes) : doc.embedPng(bytes);
}

async function encodePdf(c: HTMLCanvasElement, quality: number, preferJpeg: boolean): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const img = await embedCanvas(doc, c, quality, preferJpeg);
  // 96 dpi pixels → PDF points
  const w = (c.width * 72) / 96;
  const h = (c.height * 72) / 96;
  const page = doc.addPage([w, h]);
  page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  doc.setProducer('SSi Studios Converter');
  doc.setCreator('SSi Studios Converter');
  const out = await doc.save();
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

/** Encode an already-decoded source (lets callers re-encode without decoding again). */
export async function encodeSource(src: Source, o: ImageOptions, inputIsJpeg = false): Promise<Blob> {
  const opaque = o.format === 'jpeg' || o.format === 'bmp';
  const c = render(src, o, opaque);
  const q = Math.max(0.01, Math.min(1, o.quality / 100));
  try {
    switch (o.format) {
      case 'png':
        return await canvasToBlob(c, 'image/png');
      case 'jpeg':
        return await canvasToBlob(c, 'image/jpeg', q);
      case 'webp':
        return await canvasToBlob(c, 'image/webp', q);
      case 'avif':
        return await canvasToBlob(c, 'image/avif', q);
      case 'bmp':
        return encodeBmp(c);
      case 'ico':
        return await encodeIco(c, o.icoSizes);
      case 'pdf':
        return await encodePdf(c, q, inputIsJpeg);
    }
  } finally {
    c.width = c.height = 0;
  }
}

export type DecodedImage = Source;

export async function convertImage(file: File, o: ImageOptions): Promise<Blob> {
  const src = await decodeImage(file);
  try {
    return await encodeSource(src, o, file.type === 'image/jpeg');
  } finally {
    src.close();
  }
}

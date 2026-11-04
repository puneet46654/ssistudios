/** "Fit under N KB": search quality first, then shrink dimensions, decoding the source only once. */
import { decodeImage, encodeSource, targetSize, type ImageOptions } from './imageCodec';

export const SIZE_FITTABLE = ['jpeg', 'webp', 'avif', 'png', 'pdf'] as const;
export const canFitSize = (f: ImageOptions['format']) => (SIZE_FITTABLE as readonly string[]).includes(f);

const Q_MIN = 35; // below this JPEG/WebP artefacts get ugly; shrink pixels instead
const MIN_SIDE = 64;

export interface FitResult {
  blob: Blob;
  quality: number;
  width: number;
  height: number;
  /** true when the image had to be scaled down to fit */
  scaled: boolean;
  /** true when even the smallest attempt was still over the target */
  over: boolean;
}

export async function encodeImage(
  file: File,
  o: ImageOptions,
  targetBytes: number | null,
  progress: (p: number) => void,
): Promise<FitResult> {
  const src = await decodeImage(file);
  const isJpeg = file.type === 'image/jpeg';
  try {
    const base = targetSize(src.width, src.height, o);
    const enc = (q: number, scale: number) => encodeSource(src, { ...o, quality: q, scale }, isJpeg);

    if (!targetBytes || !canFitSize(o.format)) {
      progress(50);
      const blob = await enc(o.quality, 1);
      return { blob, quality: o.quality, width: base.w, height: base.h, scaled: false, over: false };
    }

    const lossy = o.format !== 'png';
    let scale = 1;
    let steps = 0;
    let best: Blob | null = null;
    let bestQ = o.quality;
    let smallest: { blob: Blob; q: number; scale: number } | null = null;

    for (let round = 0; round < 10; round++) {
      // 1) at the requested quality
      const top = await enc(o.quality, scale);
      progress(Math.min(95, 10 + ++steps * 6));
      if (top.size <= targetBytes) {
        best = top;
        bestQ = o.quality;
        break;
      }
      let floorBlob = top;
      let floorQ = o.quality;
      if (lossy && o.quality > Q_MIN) {
        // 2) binary search the highest quality that fits
        let lo = Q_MIN;
        let hi = o.quality;
        const low = await enc(lo, scale);
        progress(Math.min(95, 10 + ++steps * 6));
        floorBlob = low;
        floorQ = lo;
        if (low.size <= targetBytes) {
          best = low;
          bestQ = lo;
          for (let i = 0; i < 6 && hi - lo > 2; i++) {
            const mid = Math.round((lo + hi) / 2);
            const b = await enc(mid, scale);
            progress(Math.min(95, 10 + ++steps * 6));
            if (b.size <= targetBytes) {
              best = b;
              bestQ = mid;
              lo = mid;
            } else hi = mid;
          }
          break;
        }
      }
      if (!smallest || floorBlob.size < smallest.blob.size) smallest = { blob: floorBlob, q: floorQ, scale };
      // 3) shrink pixels: area scales roughly linearly with bytes
      const k = Math.max(0.45, Math.min(0.92, Math.sqrt(targetBytes / floorBlob.size) * 0.95));
      scale *= k;
      if (Math.max(base.w, base.h) * scale < MIN_SIDE) break;
    }

    if (best) {
      const { w, h } = targetSize(src.width, src.height, { ...o, scale });
      return { blob: best, quality: bestQ, width: w, height: h, scaled: scale < 1, over: false };
    }
    const s = smallest!;
    const { w, h } = targetSize(src.width, src.height, { ...o, scale: s.scale });
    return { blob: s.blob, quality: s.q, width: w, height: h, scaled: s.scale < 1, over: true };
  } finally {
    src.close();
  }
}

import { downloadBlob } from '@/lib/utils';
import type { OutputFile } from './useJobs';

/** Make file names unique within a set ("a.png", "a (2).png", ...). */
export function uniqueNames(files: OutputFile[]): OutputFile[] {
  const seen = new Map<string, number>();
  return files.map((f) => {
    const lower = f.name.toLowerCase();
    const n = seen.get(lower) ?? 0;
    seen.set(lower, n + 1);
    if (n === 0) return f;
    const m = f.name.match(/^(.*?)(\.[^.]+)?$/);
    return { ...f, name: `${m?.[1] ?? f.name} (${n + 1})${m?.[2] ?? ''}` };
  });
}

/** Download one file directly, or several bundled into a ZIP. */
export async function downloadOutputs(files: OutputFile[], zipName: string) {
  if (!files.length) return;
  if (files.length === 1) {
    downloadBlob(files[0].blob, files[0].name);
    return;
  }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const f of uniqueNames(files)) zip.file(f.name, f.blob);
  // Most outputs (images, video, pdf) are already compressed; STORE is much faster.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  downloadBlob(blob, zipName.endsWith('.zip') ? zipName : `${zipName}.zip`);
}

export function baseName(name: string) {
  return name.replace(/\.[^./\\]+$/, '') || 'file';
}

export function extOf(name: string) {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

/**
 * Lazy ffmpeg.wasm loader.
 *
 * - Core is fetched from unpkg as blob URLs (same-origin for the worker).
 * - Multi-threaded core only when the page is crossOriginIsolated (SharedArrayBuffer available);
 *   falls back to the single-threaded core if that fails.
 * - The @ffmpeg/ffmpeg class worker is supplied as an inline blob module, so it inherits the
 *   page's COOP/COEP policy (a network worker from /_next/static would lack the COEP header and
 *   be blocked on a cross-origin-isolated page) and doesn't depend on bundler worker support.
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg';

const CORE_VERSION = '0.12.10';
const CDN = 'https://unpkg.com';

// Mirror of @ffmpeg/ffmpeg@0.12 dist/esm/worker.js, self-contained.
const WORKER_SOURCE = `
let ffmpeg;
const load = async ({ coreURL, wasmURL, workerURL }) => {
  const first = !ffmpeg;
  try { importScripts(coreURL); } catch {
    self.createFFmpegCore = (await import(coreURL)).default;
    if (!self.createFFmpegCore) throw new Error('failed to import ffmpeg-core.js');
  }
  ffmpeg = await self.createFFmpegCore({
    mainScriptUrlOrBlob: coreURL + '#' + btoa(JSON.stringify({ wasmURL, workerURL })),
  });
  ffmpeg.setLogger((data) => self.postMessage({ type: 'LOG', data }));
  ffmpeg.setProgress((data) => self.postMessage({ type: 'PROGRESS', data }));
  return first;
};
const handlers = {
  LOAD: (d) => load(d),
  EXEC: ({ args, timeout = -1 }) => { ffmpeg.setTimeout(timeout); ffmpeg.exec(...args); const r = ffmpeg.ret; ffmpeg.reset(); return r; },
  FFPROBE: ({ args, timeout = -1 }) => { ffmpeg.setTimeout(timeout); ffmpeg.ffprobe(...args); const r = ffmpeg.ret; ffmpeg.reset(); return r; },
  WRITE_FILE: ({ path, data }) => { ffmpeg.FS.writeFile(path, data); return true; },
  READ_FILE: ({ path, encoding }) => ffmpeg.FS.readFile(path, { encoding }),
  DELETE_FILE: ({ path }) => { ffmpeg.FS.unlink(path); return true; },
  RENAME: ({ oldPath, newPath }) => { ffmpeg.FS.rename(oldPath, newPath); return true; },
  CREATE_DIR: ({ path }) => { ffmpeg.FS.mkdir(path); return true; },
  LIST_DIR: ({ path }) => ffmpeg.FS.readdir(path).map((name) => ({ name, isDir: ffmpeg.FS.isDir(ffmpeg.FS.stat(path + '/' + name).mode) })),
  DELETE_DIR: ({ path }) => { ffmpeg.FS.rmdir(path); return true; },
};
self.onmessage = async ({ data: { id, type, data: input } }) => {
  let data;
  try {
    if (type !== 'LOAD' && !ffmpeg) throw new Error('ffmpeg is not loaded');
    const h = handlers[type];
    if (!h) throw new Error('unknown message type');
    data = await h(input);
  } catch (e) {
    self.postMessage({ id, type: 'ERROR', data: String(e && e.message ? e.message : e) });
    return;
  }
  const trans = data instanceof Uint8Array ? [data.buffer] : [];
  self.postMessage({ id, type, data }, trans);
};
`;

export interface LoadStatus {
  phase: 'downloading' | 'starting';
  /** 0..1 when known */
  progress?: number;
  multiThread: boolean;
}

export interface Engine {
  ffmpeg: FFmpeg;
  multiThread: boolean;
}

let enginePromise: Promise<Engine> | null = null;
let current: Engine | null = null;
const blobCache = new Map<string, Promise<string>>();

async function blobURL(url: string, mime: string, onProgress?: (p: number) => void) {
  const cached = blobCache.get(url);
  if (cached) return cached;
  const p = (async () => {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`Failed to download ${url.split('/').pop()} (${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      if (total && onProgress) onProgress(Math.min(1, received / total));
    }
    return URL.createObjectURL(new Blob(chunks as BlobPart[], { type: mime }));
  })();
  blobCache.set(url, p);
  p.catch(() => blobCache.delete(url));
  return p;
}

async function start(multiThread: boolean, onStatus: (s: LoadStatus) => void): Promise<Engine> {
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const pkg = multiThread ? 'core-mt' : 'core';
  const base = `${CDN}/@ffmpeg/${pkg}@${CORE_VERSION}/dist/esm`;
  onStatus({ phase: 'downloading', progress: 0, multiThread });
  const [coreURL, wasmURL, workerURL, classWorkerURL] = await Promise.all([
    blobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
    blobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm', (p) => onStatus({ phase: 'downloading', progress: p, multiThread })),
    multiThread ? blobURL(`${base}/ffmpeg-core.worker.js`, 'text/javascript') : Promise.resolve(undefined),
    Promise.resolve(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))),
  ]);
  onStatus({ phase: 'starting', multiThread });
  const ffmpeg = new FFmpeg();
  try {
    await ffmpeg.load({ coreURL, wasmURL, workerURL, classWorkerURL });
  } catch (e) {
    ffmpeg.terminate();
    throw e;
  }
  return { ffmpeg, multiThread };
}

/** Load (once) and return the shared engine. */
export function getEngine(onStatus: (s: LoadStatus) => void): Promise<Engine> {
  if (current) return Promise.resolve(current);
  if (!enginePromise) {
    const canMT = allowMultiThread && supportsMultiThread();
    enginePromise = (async () => {
      if (canMT) {
        try {
          return await start(true, onStatus);
        } catch (e) {
          console.warn('Multi-threaded ffmpeg failed to load, falling back to single-threaded.', e);
        }
      }
      return start(false, onStatus);
    })()
      .then((eng) => {
        current = eng;
        return eng;
      })
      .finally(() => {
        enginePromise = null;
      });
  }
  return enginePromise;
}

export function isEngineLoaded() {
  return !!current;
}

export function supportsMultiThread() {
  return typeof window !== 'undefined' && window.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined';
}

let allowMultiThread = true;

/** Switch to the single-threaded core from now on (used when the MT core stalls). */
export function disableMultiThread() {
  allowMultiThread = false;
  if (current?.multiThread) terminateEngine();
}

/** Kill the worker (cancels a running exec). The next getEngine() reloads from cached blobs. */
export function terminateEngine() {
  if (current) {
    try {
      current.ffmpeg.terminate();
    } catch {
      /* ignore */
    }
    current = null;
  }
}

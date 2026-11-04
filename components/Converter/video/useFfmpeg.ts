'use client';

import { useCallback, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { withExtension } from '@/lib/utils';
import { extOf } from '../shared/download';
import { CancelledError, type Job, type JobContext, type OutputFile } from '../shared/useJobs';
import { MIME, buildArgs, isAudioFormat, mediaKind, validateTrim, type VideoOptions } from './ffmpegArgs';
import { disableMultiThread, getEngine, isEngineLoaded, terminateEngine, type Engine } from './ffmpegEngine';

const STALL_MS = 60_000;

export type EngineState =
  | { s: 'idle' }
  | { s: 'loading'; progress?: number; phase: 'downloading' | 'starting' }
  | { s: 'ready'; multiThread: boolean }
  | { s: 'error'; message: string };

function hms(str: string) {
  const m = str.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** Turn ffmpeg log noise into a sentence a non-expert can act on. */
function explain(logs: string[], o: VideoOptions): string {
  const text = logs.join('\n');
  if (/does not contain any stream|Output file is empty|matches no streams/i.test(text)) {
    return isAudioFormat(o.format) ? 'This file has no sound track to extract.' : 'No playable video found in this file.';
  }
  if (o.copy && /(Could not find tag for codec|not currently supported in container|Could not write header|codec not supported)/i.test(text)) {
    return 'This video can’t be repackaged without re-encoding. Turn off “Keep original quality” and try again.';
  }
  if (/Invalid data found when processing input|moov atom not found|could not find codec parameters/i.test(text)) {
    return 'The file is damaged, incomplete, or in a format the browser engine can’t read.';
  }
  if (/OOM|out of memory|Aborted\(\)|memory access out of bounds/i.test(text)) {
    return 'The browser ran out of memory. Try a shorter clip, a lower resolution, or a smaller file.';
  }
  const line = [...logs]
    .reverse()
    .find((l) => /error|invalid|unsupported|not supported|unknown|could not|failed|unable/i.test(l) && !/^Conversion failed/i.test(l.trim()));
  return line ? `Conversion failed: ${line.trim()}` : 'Conversion failed.';
}

/** Duration in seconds via a hidden <video>/<audio> element (fast; works for MP4/WebM/most MOV). */
export function probeDurationDom(file: File, timeoutMs = 6000): Promise<number | null> {
  return new Promise((resolve) => {
    const kind = mediaKind(file);
    const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (v: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      el.removeAttribute('src');
      el.load();
      resolve(v);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    el.preload = 'metadata';
    el.muted = true;
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

/** Grab a small poster frame (data URL) for a video, or null if the browser can't decode it. */
export function videoPoster(file: File, size = 96): Promise<string | null> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (r: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      v.removeAttribute('src');
      v.load();
      resolve(r);
    };
    const timer = setTimeout(() => done(null), 8000);
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.onloadeddata = () => {
      try {
        v.currentTime = Math.min(1, (v.duration || 2) / 4);
      } catch {
        done(null);
      }
    };
    v.onseeked = () => {
      try {
        const k = size / Math.max(v.videoWidth, v.videoHeight, 1);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(v.videoWidth * k));
        c.height = Math.max(1, Math.round(v.videoHeight * k));
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
        done(c.toDataURL('image/jpeg', 0.7));
      } catch {
        done(null);
      }
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

export interface RunExtras {
  /** Fit the video under this many bytes by capping the bitrate. */
  targetBytes?: number | null;
  /** Override output file name. */
  outName?: (file: File) => string;
}

/** Shared ffmpeg.wasm runner: engine lifecycle, progress from logs, stall watchdog, fit-to-size. */
export function useFfmpeg() {
  const [engine, setEngine] = useState<EngineState>(() => (isEngineLoaded() ? { s: 'ready', multiThread: false } : { s: 'idle' }));
  const engineRef = useRef<Engine | null>(null);

  const ensure = useCallback(async () => {
    try {
      const eng = await getEngine((st) => setEngine({ s: 'loading', phase: st.phase, progress: st.progress }));
      engineRef.current = eng;
      setEngine({ s: 'ready', multiThread: eng.multiThread });
      return eng;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setEngine({ s: 'error', message: `Couldn’t load the video engine (${message}). Check your internet connection and try again.` });
      throw new Error('The video engine failed to load.');
    }
  }, []);

  const onCancel = useCallback(() => {
    terminateEngine();
    engineRef.current = null;
    setEngine({ s: 'idle' });
  }, []);

  /** Run one ffmpeg pass. Returns output bytes + the log lines. */
  const pass = useCallback(
    async (job: Job, ctx: JobContext, o: VideoOptions, range: [number, number], retried = false): Promise<{ bytes: Uint8Array; duration: number | null }> => {
      const eng = await ensure();
      const { ffmpeg } = eng;
      if (ctx.isCancelled()) throw new CancelledError();
      const kind = mediaKind(job.file);
      const inName = `in_${job.id}.${extOf(job.file.name) || 'bin'}`;
      const outName = `out_${job.id}.${o.format}`;
      const args = buildArgs(inName, outName, o, kind === 'audio');
      if (eng.multiThread) {
        // core-mt has a fixed pthread pool; ffmpeg's "auto" thread counts exhaust it and deadlock.
        args.splice(args.indexOf('-i'), 0, '-threads', '2');
        args.splice(args.length - 1, 0, '-filter_threads', '1', '-threads', '2');
      }
      const t = validateTrim(o);
      const [p0, p1] = range;
      const logs: string[] = [];
      let total: number | null = t.duration;
      let srcDuration: number | null = null;
      let lastActivity = Date.now();
      let stalled = false;
      const onLog = ({ message }: { message: string }) => {
        lastActivity = Date.now();
        logs.push(message);
        if (logs.length > 80) logs.shift();
        const d = message.match(/Duration:\s*([\d:.]+)/);
        if (d && srcDuration === null) srcDuration = hms(d[1]);
        if (total === null && srcDuration) total = Math.max(0.1, srcDuration - (t.start ?? 0));
        const tm = message.match(/time=\s*(-?[\d:.]+)/);
        if (tm && total) {
          const cur = hms(tm[1]);
          if (cur !== null) ctx.progress(p0 + Math.min(1, cur / total) * (p1 - p0));
        }
      };
      ffmpeg.on('log', onLog);
      const watchdog = setInterval(() => {
        if (Date.now() - lastActivity > STALL_MS) {
          stalled = true;
          clearInterval(watchdog);
          terminateEngine();
        }
      }, 2000);
      try {
        await ffmpeg.writeFile(inName, new Uint8Array(await job.file.arrayBuffer()));
        lastActivity = Date.now();
        const code = await ffmpeg.exec(args);
        if (code !== 0) throw new Error(explain(logs, o));
        const data = await ffmpeg.readFile(outName);
        if (!(data instanceof Uint8Array) || data.length === 0) throw new Error(explain(logs, o));
        // copy out of a SharedArrayBuffer (multi-threaded core) so Blob() accepts it
        const bytes = data.buffer instanceof ArrayBuffer ? data : new Uint8Array(data);
        return { bytes, duration: srcDuration };
      } catch (e) {
        if (ctx.isCancelled()) throw new CancelledError();
        if (stalled) {
          engineRef.current = null;
          if (eng.multiThread && !retried) {
            disableMultiThread();
            toast('Retrying in single-threaded mode…');
            return pass(job, ctx, o, range, true);
          }
          throw new Error('The video engine stopped responding. Try a smaller file or a lower resolution.');
        }
        if (e instanceof Error && /terminate/i.test(e.message)) throw new CancelledError();
        throw e instanceof Error ? e : new Error(explain(logs, o));
      } finally {
        clearInterval(watchdog);
        ffmpeg.off('log', onLog);
        if (engineRef.current === eng) {
          await ffmpeg.deleteFile(inName).catch(() => {});
          await ffmpeg.deleteFile(outName).catch(() => {});
        }
      }
    },
    [ensure],
  );

  /** Probe duration with ffmpeg itself (works for MKV/AVI etc. that the browser can't open). */
  const probeFfmpeg = useCallback(
    async (job: Job): Promise<number | null> => {
      const { ffmpeg } = await ensure();
      const inName = `probe_${job.id}.${extOf(job.file.name) || 'bin'}`;
      let dur: number | null = null;
      const onLog = ({ message }: { message: string }) => {
        const d = message.match(/Duration:\s*([\d:.]+)/);
        if (d && dur === null) dur = hms(d[1]);
      };
      ffmpeg.on('log', onLog);
      try {
        await ffmpeg.writeFile(inName, new Uint8Array(await job.file.arrayBuffer()));
        await ffmpeg.exec(['-hide_banner', '-i', inName]).catch(() => 1);
      } finally {
        ffmpeg.off('log', onLog);
        await ffmpeg.deleteFile(inName).catch(() => {});
      }
      return dur;
    },
    [ensure],
  );

  const process = useCallback(
    async (job: Job, ctx: JobContext, o: VideoOptions, extra: RunExtras = {}): Promise<OutputFile[]> => {
      const name = extra.outName?.(job.file) ?? withExtension(job.file.name, o.format);
      const mime = MIME[o.format];
      ctx.progress(1);
      const target = extra.targetBytes && extra.targetBytes > 0 && !isAudioFormat(o.format) && o.format !== 'gif' ? extra.targetBytes : null;
      if (!target) {
        const { bytes } = await pass(job, ctx, o, [3, 99]);
        return [{ name, blob: new Blob([bytes as BlobPart], { type: mime }) }];
      }

      // Fit under a size: bitrate = (bytes × 8 / seconds) − audio, with a safety margin.
      const t = validateTrim(o);
      let duration = t.duration;
      if (!duration) {
        const full = (await probeDurationDom(job.file)) ?? (await probeFfmpeg(job));
        if (full) duration = Math.max(0.5, full - (t.start ?? 0));
      }
      if (!duration) throw new Error('Couldn’t read this video’s length, so a target size can’t be computed. Turn off “Fit under” and pick a quality instead.');
      const audioKbps = o.mute ? 0 : parseInt(o.audioBitrate, 10);
      const totalKbps = (target * 8) / 1000 / duration;
      let videoKbps = Math.floor(totalKbps * 0.9 - audioKbps);
      if (videoKbps < 80) {
        throw new Error(
          `${Math.round(duration)} s is too long to fit under ${(target / 1048576).toFixed(1)} MB at watchable quality. Trim the clip or choose a larger target.`,
        );
      }
      let res = o.resolution;
      // Low bitrates look far better at a lower resolution.
      const cap = videoKbps < 350 ? '360' : videoKbps < 700 ? '480' : videoKbps < 1500 ? '720' : null;
      if (cap && (res === 'original' || Number(res) > Number(cap))) {
        res = cap;
        ctx.warn(`Lowered to ${cap}p so it fits the size limit with acceptable quality.`);
      }
      let opts: VideoOptions = { ...o, resolution: res, copy: false, maxKbps: videoKbps };
      let { bytes } = await pass(job, ctx, opts, [4, 92]);
      if (bytes.length > target) {
        // one corrective pass
        videoKbps = Math.floor(videoKbps * (target / bytes.length) * 0.92);
        if (videoKbps >= 60) {
          ctx.warn('First pass came out slightly large — re-encoded at a lower bitrate.');
          opts = { ...opts, maxKbps: videoKbps, crf: Math.max(opts.crf, 28) };
          ({ bytes } = await pass(job, ctx, opts, [92, 99]));
        }
      }
      if (bytes.length > target) ctx.warn(`Ended up slightly over the target. Choose a smaller target or trim the clip.`);
      return [{ name, blob: new Blob([bytes as BlobPart], { type: mime }) }];
    },
    [pass, probeFfmpeg],
  );

  return { engine, ensure, process, onCancel };
}

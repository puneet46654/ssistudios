'use client';

import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Cpu, Film, Music, RefreshCw, Scissors, ShieldCheck, Square, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dropzone } from '@/components/ui/dropzone';
import { Field, Input, Label, Select } from '@/components/ui/input';
import { Badge, ProgressBar } from '@/components/ui/misc';
import { withExtension } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle, ToolLayout, type Choice } from '../shared/controls';
import { extOf } from '../shared/download';
import { FileQueue } from '../shared/FileQueue';
import { CancelledError, useJobs, type Job, type JobContext, type OutputFile } from '../shared/useJobs';
import {
  MIME,
  buildArgs,
  isAudioFormat,
  mediaKind,
  validateTrim,
  type OutFormat,
  type VideoOptions,
} from './ffmpegArgs';
import { disableMultiThread, getEngine, supportsMultiThread, terminateEngine, type Engine } from './ffmpegEngine';

const WARN_BYTES = 500 * 1024 * 1024;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const STALL_MS = 60_000;

const DEFAULTS: VideoOptions = {
  format: 'mp4',
  resolution: 'original',
  crf: 26,
  preset: 'veryfast',
  fps: 'original',
  gifFps: 12,
  trimStart: '',
  trimEnd: '',
  mute: false,
  copy: false,
  audioBitrate: '192k',
};

type EngineState =
  | { s: 'idle' }
  | { s: 'loading'; progress?: number; phase: 'downloading' | 'starting' }
  | { s: 'ready'; multiThread: boolean }
  | { s: 'error'; message: string };

function hms(str: string) {
  const m = str.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

function explain(logs: string[], o: VideoOptions): string {
  const text = logs.join('\n');
  if (/does not contain any stream|Output file is empty|matches no streams/i.test(text)) {
    return isAudioFormat(o.format) ? 'This file has no audio track to extract.' : 'No usable video stream found in this file.';
  }
  if (o.copy && /(Could not find tag for codec|not currently supported in container|Could not write header|codec not supported)/i.test(text)) {
    return 'Fast copy isn’t possible: this file’s codecs aren’t allowed in the chosen container. Turn off “Fast copy” to re-encode.';
  }
  if (/Invalid data found when processing input|moov atom not found|could not find codec parameters/i.test(text)) {
    return 'The file is damaged or uses a format ffmpeg can’t read.';
  }
  if (/OOM|out of memory|Aborted\(\)|memory access out of bounds/i.test(text)) {
    return 'The browser ran out of memory. Try a shorter clip, a lower resolution, or a smaller file.';
  }
  const line = [...logs]
    .reverse()
    .find((l) => /error|invalid|unsupported|not supported|unknown|could not|failed|unable/i.test(l) && !/^Conversion failed/i.test(l.trim()));
  return line ? `ffmpeg: ${line.trim()}` : 'Conversion failed.';
}

export default function VideoConverter() {
  const api = useJobs();
  const [opts, setOpts] = useState<VideoOptions>(DEFAULTS);
  const [engine, setEngine] = useState<EngineState>({ s: 'idle' });
  const engineRef = useRef<Engine | null>(null);

  const set = <K extends keyof VideoOptions>(k: K, v: VideoOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const key = useMemo(() => JSON.stringify(opts), [opts]);
  const pending = api.pendingFor(key).length;
  const trim = validateTrim(opts);
  const audioOut = isAudioFormat(opts.format);
  const gif = opts.format === 'gif';
  const reencode = !audioOut && !gif && !opts.copy;

  const ensureEngine = async () => {
    try {
      const eng = await getEngine((st) => setEngine({ s: 'loading', phase: st.phase, progress: st.progress }));
      engineRef.current = eng;
      setEngine({ s: 'ready', multiThread: eng.multiThread });
      return eng;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setEngine({ s: 'error', message: `Couldn’t load the video engine: ${message}. Check your connection and try again.` });
      throw new Error('Video engine failed to load.');
    }
  };

  const onFiles = (files: File[]) => {
    let warned = false;
    api.add(files, (f) => {
      const kind = mediaKind(f);
      if (!kind) return { error: 'Not a video or audio file.' };
      if (f.size > MAX_BYTES) return { error: 'Too large for in-browser conversion (limit 2 GB).' };
      if (f.size > WARN_BYTES) {
        warned = true;
        return { warning: 'Large file — conversion may be slow and use a lot of memory.' };
      }
    });
    if (warned) toast('Large files can take a long time in the browser. Keep this tab open.');
  };

  const processOne = async (job: Job, ctx: JobContext, o: VideoOptions, retried = false): Promise<OutputFile[]> => {
    const eng = await ensureEngine();
    const { ffmpeg } = eng;
    if (ctx.isCancelled()) throw new CancelledError();
    const kind = mediaKind(job.file);
    const outExt = o.format;
    const inName = `in_${job.id}.${extOf(job.file.name) || 'bin'}`;
    const outName = `out_${job.id}.${outExt}`;
    const args = buildArgs(inName, outName, o, kind === 'audio');
    if (eng.multiThread) {
      // core-mt has a fixed pthread pool; ffmpeg's "auto" thread counts exhaust it and deadlock
      // (verified: libx264 init hangs). Small explicit counts are fast and reliable.
      args.splice(args.indexOf('-i'), 0, '-threads', '2');
      args.splice(args.length - 1, 0, '-filter_threads', '1', '-threads', '2');
    }
    const t = validateTrim(o);

    const logs: string[] = [];
    let total: number | null = t.duration;
    let lastActivity = Date.now();
    let stalled = false;
    const onLog = ({ message }: { message: string }) => {
      lastActivity = Date.now();
      logs.push(message);
      if (logs.length > 80) logs.shift();
      if (total === null) {
        const d = message.match(/Duration:\s*([\d:.]+)/);
        const sec = d ? hms(d[1]) : null;
        if (sec) total = Math.max(0.1, sec - (t.start ?? 0));
      }
      const tm = message.match(/time=\s*(-?[\d:.]+)/);
      if (tm && total) {
        const cur = hms(tm[1]);
        if (cur !== null) ctx.progress(5 + (cur / total) * 93);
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
      ctx.progress(1);
      await ffmpeg.writeFile(inName, new Uint8Array(await job.file.arrayBuffer()));
      ctx.progress(5);
      lastActivity = Date.now();
      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error(explain(logs, o));
      const data = await ffmpeg.readFile(outName);
      if (!(data instanceof Uint8Array) || data.length === 0) throw new Error(explain(logs, o));
      const bytes = data.buffer instanceof ArrayBuffer ? data : new Uint8Array(data);
      const name = withExtension(job.file.name, outExt);
      return [{ name, blob: new Blob([bytes as BlobPart], { type: MIME[o.format] }) }];
    } catch (e) {
      if (ctx.isCancelled()) throw new CancelledError();
      if (stalled) {
        engineRef.current = null;
        if (eng.multiThread && !retried) {
          // The multi-threaded core occasionally deadlocks on some inputs; retry single-threaded.
          disableMultiThread();
          toast('Retrying in single-threaded mode…');
          return processOne(job, ctx, o, true);
        }
        throw new Error('ffmpeg stopped responding. Try a smaller file or lower resolution.');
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
  };

  const convert = async () => {
    if (trim.error) {
      toast.error(trim.error);
      return;
    }
    const snapshot = opts;
    const ok = await api.run(key, (job, ctx) => processOne(job, ctx, snapshot), {
      onCancel: () => {
        terminateEngine();
        engineRef.current = null;
        setEngine({ s: 'idle' });
      },
    });
    if (ok) toast.success(`Converted ${ok} file${ok > 1 ? 's' : ''}`);
  };

  const preload = () => {
    ensureEngine().catch(() => {});
  };

  const videoOptions = (['mp4', 'webm', 'mov', 'mkv', 'avi', 'gif'] as const).map((v) => ({ value: v as OutFormat, label: v.toUpperCase() }));
  const audioOptions: Choice<OutFormat>[] = [
    { value: 'mp3', label: 'MP3' },
    { value: 'wav', label: 'WAV' },
    { value: 'm4a', label: 'AAC', hint: '.m4a' },
    { value: 'ogg', label: 'OGG' },
    { value: 'flac', label: 'FLAC' },
    { value: 'opus', label: 'Opus' },
  ];

  const qualityLabel = opts.crf <= 21 ? 'High' : opts.crf <= 28 ? 'Balanced' : opts.crf <= 34 ? 'Smaller' : 'Smallest';

  return (
    <ToolLayout
      main={
        <>
          <Dropzone
            onFiles={onFiles}
            accept={{
              'video/*': ['.mp4', '.m4v', '.mov', '.mkv', '.webm', '.avi', '.wmv', '.flv', '.3gp', '.mpg', '.mpeg', '.ts', '.mts', '.m2ts', '.ogv'],
              'audio/*': ['.mp3', '.wav', '.aac', '.m4a', '.ogg', '.oga', '.opus', '.flac', '.wma', '.amr', '.aif', '.aiff'],
            }}
            title="Drop videos or audio here or click to browse"
            hint="MP4, MOV, MKV, WebM, AVI, WMV, FLV, 3GP · MP3, WAV, AAC, M4A, OGG, FLAC, WMA"
          />
          <FileQueue
            api={api}
            title="Media"
            zipName="converted-media"
            icon={Film}
            stale={key}
            thumb={(job) => (mediaKind(job.file) === 'audio' ? <Music className="size-[18px]" /> : null)}
          />
        </>
      }
      side={
        <Card>
          <CardHeader
            title="Output settings"
            description="Powered by ffmpeg.wasm, running locally."
            actions={
              engine.s === 'ready' ? (
                <Badge tone="success">
                  <Cpu className="size-3" />
                  {engine.multiThread ? 'Multi-threaded' : 'Ready'}
                </Badge>
              ) : null
            }
          />
          <CardBody className="space-y-5">
            {engine.s === 'idle' && (
              <Note icon={<Cpu />}>
                <span>
                  The video engine (~31 MB) downloads on first use and is cached by your browser.{' '}
                  <button type="button" onClick={preload} className="font-medium text-accent hover:underline">
                    Load it now
                  </button>
                  {supportsMultiThread() ? ' · multi-threading available.' : ''}
                </span>
              </Note>
            )}
            {engine.s === 'loading' && (
              <div className="space-y-2 rounded-xl bg-accent-soft px-3 py-2.5">
                <p className="text-xs font-medium text-accent">
                  {engine.phase === 'downloading'
                    ? `Downloading video engine${engine.progress !== undefined ? ` · ${Math.round(engine.progress * 100)}%` : '…'}`
                    : 'Starting video engine…'}
                </p>
                <ProgressBar value={engine.phase === 'starting' ? 100 : (engine.progress ?? 0) * 100} />
              </div>
            )}
            {engine.s === 'error' && (
              <Note tone="danger" icon={<AlertTriangle />}>
                {engine.message}{' '}
                <button type="button" onClick={preload} className="font-medium underline">
                  Retry
                </button>
              </Note>
            )}

            <ChoiceGroup label="Video" value={opts.format} onChange={(v) => set('format', v)} options={videoOptions} />
            <ChoiceGroup label="Audio only (extract / convert)" value={opts.format} onChange={(v) => set('format', v)} options={audioOptions} />

            {!audioOut && !gif && (
              <Toggle
                checked={opts.copy}
                onChange={(v) => set('copy', v)}
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="size-3.5 text-muted" /> Fast copy (no re-encode)
                  </span>
                }
                hint="Changes the container only — near-instant, lossless. Works when codecs fit (e.g. MOV/MKV → MP4)."
              />
            )}

            {(reencode || gif) && (
              <div className="grid grid-cols-2 gap-2">
                <Field label={gif ? 'Max height' : 'Resolution'}>
                  <Select value={opts.resolution} onChange={(e) => set('resolution', e.target.value as VideoOptions['resolution'])}>
                    <option value="original">{gif ? '480p (default)' : 'Original'}</option>
                    <option value="2160">2160p (4K)</option>
                    <option value="1440">1440p</option>
                    <option value="1080">1080p</option>
                    <option value="720">720p</option>
                    <option value="480">480p</option>
                    <option value="360">360p</option>
                    <option value="240">240p</option>
                  </Select>
                </Field>
                {gif ? (
                  <Field label="Frame rate">
                    <Select value={String(opts.gifFps)} onChange={(e) => set('gifFps', Number(e.target.value))}>
                      {[5, 8, 10, 12, 15, 20, 24, 30].map((n) => (
                        <option key={n} value={n}>
                          {n} fps
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : (
                  <Field label="Frame rate">
                    <Select value={opts.fps} onChange={(e) => set('fps', e.target.value as VideoOptions['fps'])}>
                      <option value="original">Original</option>
                      <option value="60">60 fps</option>
                      <option value="30">30 fps</option>
                      <option value="24">24 fps</option>
                      <option value="15">15 fps</option>
                      <option value="10">10 fps</option>
                    </Select>
                  </Field>
                )}
              </div>
            )}

            {reencode && (
              <>
                <RangeField
                  label="Quality (CRF)"
                  min={18}
                  max={40}
                  value={opts.crf}
                  onChange={(v) => set('crf', v)}
                  display={`${opts.crf} · ${qualityLabel}`}
                  hint="Lower CRF = better quality and bigger file. 23–28 suits most uses."
                />
                <ChoiceGroup
                  label="Encoding speed"
                  value={opts.preset}
                  onChange={(v) => set('preset', v)}
                  options={[
                    { value: 'ultrafast', label: 'Fastest' },
                    { value: 'veryfast', label: 'Fast' },
                    { value: 'medium', label: 'Smaller' },
                  ]}
                />
              </>
            )}

            {!gif && (!opts.copy || audioOut) && opts.format !== 'wav' && opts.format !== 'flac' && !(opts.mute && !audioOut) && (
              <Field label="Audio bitrate">
                <Select value={opts.audioBitrate} onChange={(e) => set('audioBitrate', e.target.value as VideoOptions['audioBitrate'])}>
                  {(['96k', '128k', '192k', '256k', '320k'] as const).map((b) => (
                    <option key={b} value={b}>
                      {b.replace('k', ' kbps')}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {!audioOut && !gif && <Toggle checked={opts.mute} onChange={(v) => set('mute', v)} label="Remove audio (mute)" />}

            <div className="space-y-2 border-t border-border-soft pt-4">
              <Label className="inline-flex items-center gap-1.5">
                <Scissors className="size-3.5 text-muted" /> Trim (optional)
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Start · 0:00"
                  aria-label="Trim start"
                  value={opts.trimStart}
                  onChange={(e) => set('trimStart', e.target.value)}
                  aria-invalid={!!trim.error && !!opts.trimStart}
                />
                <Input
                  placeholder="End · e.g. 1:30"
                  aria-label="Trim end"
                  value={opts.trimEnd}
                  onChange={(e) => set('trimEnd', e.target.value)}
                  aria-invalid={!!trim.error && !!opts.trimEnd}
                />
              </div>
              {trim.error ? (
                <p className="text-xs text-danger">{trim.error}</p>
              ) : (
                <p className="text-xs text-muted">Seconds or mm:ss. {opts.copy ? 'With fast copy, cuts snap to the nearest keyframe.' : ''}</p>
              )}
            </div>

            <Note icon={<ShieldCheck />}>
              Files never leave your device. Browser conversion is slower than desktop apps — files over ~500 MB may be slow or run out
              of memory.
            </Note>

            {api.running ? (
              <Button className="w-full" size="lg" variant="danger" onClick={api.cancel}>
                <Square /> Cancel
              </Button>
            ) : (
              <Button className="w-full" size="lg" onClick={convert} disabled={!pending || engine.s === 'loading'}>
                <RefreshCw />
                {pending ? `Convert ${pending} file${pending > 1 ? 's' : ''}` : 'Add files to convert'}
              </Button>
            )}
          </CardBody>
        </Card>
      }
    />
  );
}

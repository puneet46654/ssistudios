'use client';

import { useCallback, useState } from 'react';
import { AlertTriangle, Cpu, Info, Scissors } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Field, Input, Label, Select } from '@/components/ui/input';
import { Badge, ProgressBar } from '@/components/ui/misc';
import { withExtension } from '@/lib/utils';
import { ChoiceGroup, Note, RangeField, Toggle } from '../shared/controls';
import { extOf } from '../shared/download';
import type { Job, JobContext, OutputFile } from '../shared/useJobs';
import { TASK_BY_SLUG, type TaskSlug } from '../tasks';
import { AUDIO_FORMATS, VIDEO_FORMATS, formatSeconds, mediaKind, validateTrim, type AudioFormat, type OutFormat, type VideoFormat, type VideoOptions } from '../video/ffmpegArgs';
import { supportsMultiThread } from '../video/ffmpegEngine';
import { probeDurationDom, useFfmpeg, type EngineState } from '../video/useFfmpeg';
import { Workspace } from '../workspace/Workspace';
import { Advanced, PresetCards, Summary, TargetSize } from '../workspace/parts';
import { targetBytes, useTaskSettings, type PresetDef } from '../workspace/useTaskSettings';

const WARN_BYTES = 500 * 1024 * 1024;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const VIDEO_HINT = 'MP4, MOV, MKV, WebM, AVI, WMV, 3GP';
const AUDIO_HINT = 'MP3, M4A, WAV, AAC, OGG, OPUS, FLAC, AMR, WMA';

const inspectMedia = (f: File) => {
  if (f.size > MAX_BYTES) return { error: 'Too large to convert in the browser (limit 2 GB). Trim it on a desktop app first.' };
  if (f.size > WARN_BYTES) return { warning: 'Large file — this can take several minutes. Keep this tab open.' };
};

/** Highest-quality baseline: original size and frame rate, visually lossless quality, top audio bitrate. */
const BASE: VideoOptions = {
  format: 'mp4',
  resolution: 'original',
  crf: 17,
  preset: 'veryfast',
  fps: 'original',
  gifFps: 12,
  trimStart: '',
  trimEnd: '',
  mute: false,
  copy: false,
  audioBitrate: '320k',
  maxKbps: null,
};

/* ------------------------------ shared bits ------------------------------ */

function EngineNotice({ engine, onLoad }: { engine: EngineState; onLoad: () => void }) {
  if (engine.s === 'ready') {
    return (
      <div className="flex items-center gap-2 px-1 text-xs text-muted">
        <Badge tone="success">
          <Cpu className="size-3" /> Video engine ready
        </Badge>
        {engine.multiThread && <span>multi-threaded</span>}
      </div>
    );
  }
  if (engine.s === 'loading') {
    return (
      <Card className="space-y-2 p-4">
        <p className="text-xs font-medium text-accent">
          {engine.phase === 'downloading'
            ? `Downloading video engine${engine.progress !== undefined ? ` · ${Math.round(engine.progress * 100)}%` : '…'} (one time, ~31 MB)`
            : 'Starting video engine…'}
        </p>
        <ProgressBar value={engine.phase === 'starting' ? 100 : (engine.progress ?? 0) * 100} />
      </Card>
    );
  }
  if (engine.s === 'error') {
    return (
      <Note tone="danger" icon={<AlertTriangle />}>
        {engine.message}{' '}
        <button type="button" onClick={onLoad} className="font-medium underline">
          Retry
        </button>
      </Note>
    );
  }
  return (
    <Note icon={<Cpu />}>
      The first video job downloads the conversion engine (~31 MB, then cached).{' '}
      <button type="button" onClick={onLoad} className="font-medium text-accent hover:underline">
        Load it now
      </button>
      . Browser conversion is slower than desktop apps{supportsMultiThread() ? '' : ' (single-threaded in this browser)'}.
    </Note>
  );
}

/** Media lengths for list rows and trim hints. */
function useDurations() {
  const [map, setMap] = useState<Record<string, number | null>>({});
  const onFilesAdded = useCallback((jobs: Job[]) => {
    for (const j of jobs) probeDurationDom(j.file).then((d) => setMap((m) => ({ ...m, [j.id]: d })));
  }, []);
  const rowMeta = (job: Job) => {
    const d = map[job.id];
    if (d === undefined) return mediaKind(job.file) === 'audio' ? 'audio' : 'video';
    return d ? `${formatSeconds(d).replace(/\.\d+$/, '')} long` : 'length unknown';
  };
  return { map, onFilesAdded, rowMeta };
}

function qualityLabel(crf: number) {
  if (crf <= 18) return 'Visually lossless';
  if (crf <= 22) return 'High';
  if (crf <= 27) return 'Balanced';
  if (crf <= 32) return 'Smaller';
  return 'Smallest';
}

/** Human "Quality" slider over CRF (16 best … 40 smallest). */
function QualityField({ crf, onChange }: { crf: number; onChange: (crf: number) => void }) {
  return (
    <RangeField
      label="Quality"
      min={16}
      max={40}
      value={56 - crf}
      onChange={(v) => onChange(56 - v)}
      display={qualityLabel(crf)}
      hint="Higher quality = bigger file. “Balanced” suits most sharing."
    />
  );
}

function ResolutionSelect({ value, onChange, gif }: { value: VideoOptions['resolution']; onChange: (v: VideoOptions['resolution']) => void; gif?: boolean }) {
  return (
    <Field label={gif ? 'Height' : 'Resolution'} hint={gif ? undefined : 'Never enlarged beyond the original.'}>
      <Select value={value} onChange={(e) => onChange(e.target.value as VideoOptions['resolution'])}>
        <option value="original">{gif ? '480p (default)' : 'Original'}</option>
        <option value="2160">4K (2160p)</option>
        <option value="1440">1440p</option>
        <option value="1080">Full HD (1080p)</option>
        <option value="720">HD (720p)</option>
        <option value="480">480p</option>
        <option value="360">360p</option>
        <option value="240">240p</option>
      </Select>
    </Field>
  );
}

function FpsSelect({ value, onChange }: { value: VideoOptions['fps']; onChange: (v: VideoOptions['fps']) => void }) {
  return (
    <Field label="Frame rate">
      <Select value={value} onChange={(e) => onChange(e.target.value as VideoOptions['fps'])}>
        <option value="original">Original</option>
        <option value="60">60 fps</option>
        <option value="30">30 fps</option>
        <option value="24">24 fps (film)</option>
        <option value="15">15 fps</option>
        <option value="10">10 fps</option>
      </Select>
    </Field>
  );
}

function AudioBitrateSelect({ value, onChange }: { value: VideoOptions['audioBitrate']; onChange: (v: VideoOptions['audioBitrate']) => void }) {
  return (
    <Field label="Sound quality">
      <Select value={value} onChange={(e) => onChange(e.target.value as VideoOptions['audioBitrate'])}>
        <option value="320k">Best · 320 kbps</option>
        <option value="256k">High · 256 kbps</option>
        <option value="192k">Good · 192 kbps</option>
        <option value="128k">Standard · 128 kbps</option>
        <option value="96k">Voice · 96 kbps</option>
      </Select>
    </Field>
  );
}

function TrimFields({ o, set, durations, prominent }: { o: VideoOptions; set: (k: 'trimStart' | 'trimEnd', v: string) => void; durations?: number[]; prominent?: boolean }) {
  const t = validateTrim(o);
  const single = durations && durations.length === 1 ? durations[0] : null;
  return (
    <div className={prominent ? 'space-y-2' : 'space-y-2 border-t border-border-soft pt-4'}>
      <Label className="inline-flex items-center gap-1.5">
        <Scissors className="size-3.5 text-muted" /> {prominent ? 'Keep from … to …' : 'Trim (optional)'}
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Start · 0:00" aria-label="Start time" value={o.trimStart} onChange={(e) => set('trimStart', e.target.value)} aria-invalid={!!t.error && !!o.trimStart} />
        <Input
          placeholder={single ? `End · ${formatSeconds(single).replace(/\.\d+$/, '')}` : 'End · e.g. 1:30'}
          aria-label="End time"
          value={o.trimEnd}
          onChange={(e) => set('trimEnd', e.target.value)}
          aria-invalid={!!t.error && !!o.trimEnd}
        />
      </div>
      {t.error ? (
        <p className="text-xs text-danger">{t.error}</p>
      ) : (
        <p className="text-xs text-muted">
          Seconds or minutes:seconds, e.g. 75 or 1:15. Leave empty for the start / end.
          {single && t.start !== null && t.start >= single ? ' Start is after the end of the clip.' : ''}
        </p>
      )}
    </div>
  );
}

/** Common hook for all media workspaces. */
function useMedia() {
  const ff = useFfmpeg();
  const durations = useDurations();
  const preload = () => {
    ff.ensure().catch(() => {});
  };
  return { ff, durations, preload, notice: <EngineNotice engine={ff.engine} onLoad={preload} /> };
}

const durList = (map: Record<string, number | null>) => Object.values(map).filter((d): d is number => typeof d === 'number');

/* ================================ Compress video ================================ */

const COMPRESS_PRESETS: PresetDef<VideoOptions>[] = [
  {
    id: 'whatsapp',
    title: 'WhatsApp',
    outcome: 'MP4 · 720p · under 16 MB · reduced quality',
    values: { format: 'mp4', resolution: '720', crf: 26, audioBitrate: '128k', fps: 'original' },
    target: { value: 15, unit: 'MB' },
  },
  {
    id: 'email',
    title: 'Email',
    outcome: 'MP4 · 480p · under 18 MB (fits a 25 MB email) · reduced quality',
    values: { format: 'mp4', resolution: '480', crf: 28, audioBitrate: '96k', fps: 'original' },
    target: { value: 18, unit: 'MB' },
  },
  {
    id: 'presentation',
    title: 'Presentation',
    outcome: 'MP4 · 1080p · high quality · plays in PowerPoint',
    values: { format: 'mp4', resolution: '1080', crf: 20, audioBitrate: '192k', fps: 'original' },
    target: null,
  },
];

export function CompressVideoTask({ takeInitial }: { takeInitial: () => File[] }) {
  const m = useMedia();
  const s = useTaskSettings('compress-video', BASE, COMPRESS_PRESETS, { defaultTarget: { enabled: false, value: 15, unit: 'MB' } });
  const o = s.opts;
  const target = targetBytes(s.target);
  const trim = validateTrim(o);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['compress-video']}
      takeInitial={takeInitial}
      dropHint={VIDEO_HINT}
      inspect={inspectMedia}
      optionsKey={JSON.stringify([o, target])}
      verb="Compress"
      noun={['video', 'videos']}
      zipName="compressed-videos"
      notice={m.notice}
      onFilesAdded={m.durations.onFilesAdded}
      rowMeta={m.durations.rowMeta}
      onCancel={m.ff.onCancel}
      validate={() => trim.error}
      process={async (job, ctx) => {
        const out = await m.ff.process(job, ctx, o, { targetBytes: target });
        if (!target && out[0].blob.size >= job.file.size) ctx.warn('Not smaller than the original — it was already well compressed. Try WhatsApp or Email, or set a size.');
        return out;
      }}
      settings={
        <>
          <PresetCards
            presets={COMPRESS_PRESETS}
            value={s.preset}
            onChange={s.selectPreset}
            columns={1}
            custom={{ outcome: `${s.custom.format.toUpperCase()} · ${s.custom.resolution === 'original' ? 'original size' : `${s.custom.resolution}p`} · ${qualityLabel(s.custom.crf).toLowerCase()}` }}
          />
          <TargetSize
            value={s.target}
            onChange={s.setTarget}
            examples={[
              { label: 'WhatsApp 16 MB', value: 15, unit: 'MB' },
              { label: 'Email 25 MB', value: 18, unit: 'MB' },
              { label: '50 MB', value: 48, unit: 'MB' },
              { label: '100 MB', value: 95, unit: 'MB' },
            ]}
            hint="Works out the right bitrate from the video’s length. Long clips may be lowered in resolution."
          />
          <Advanced>
            <ChoiceGroup label="Format" value={o.format as VideoFormat} onChange={(v) => s.set('format', v)} options={(['mp4', 'webm', 'mov', 'mkv'] as const).map((f) => ({ value: f, label: f.toUpperCase() }))} columns={4} />
            <QualityField crf={o.crf} onChange={(v) => s.set('crf', v)} />
            <div className="grid grid-cols-2 gap-2">
              <ResolutionSelect value={o.resolution} onChange={(v) => s.set('resolution', v)} />
              <FpsSelect value={o.fps} onChange={(v) => s.set('fps', v)} />
            </div>
            <ChoiceGroup
              label="Encoding"
              value={o.preset}
              onChange={(v) => s.set('preset', v)}
              options={[
                { value: 'ultrafast', label: 'Fastest', hint: 'bigger file' },
                { value: 'veryfast', label: 'Balanced' },
                { value: 'medium', label: 'Smaller', hint: 'much slower' },
              ]}
            />
            {!o.mute && <AudioBitrateSelect value={o.audioBitrate} onChange={(v) => s.set('audioBitrate', v)} />}
            <Toggle checked={o.mute} onChange={(v) => s.set('mute', v)} label="Remove sound" hint="Saves a little space." />
            <TrimFields o={o} set={(k, v) => s.set(k, v)} durations={durList(m.durations.map)} />
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Convert video ================================ */

interface ConvertVideoOpts extends VideoOptions {
  /** Try a lossless repackage first, re-encode only when needed. */
  keep: boolean;
}
const CONVERT_DEFAULTS: ConvertVideoOpts = { ...BASE, keep: true };
const CONTAINER_CARDS: PresetDef<ConvertVideoOpts>[] = [
  { id: 'mp4', title: 'MP4', badge: 'recommended', outcome: 'Plays in PowerPoint, WhatsApp, phones', values: { format: 'mp4' } },
  { id: 'mov', title: 'MOV', outcome: 'Apple / QuickTime, Final Cut', values: { format: 'mov' } },
  { id: 'webm', title: 'WebM', outcome: 'Web pages and browsers', values: { format: 'webm' } },
  { id: 'mkv', title: 'MKV', outcome: 'Archiving, many tracks', values: { format: 'mkv' } },
  { id: 'avi', title: 'AVI', outcome: 'Older Windows software', values: { format: 'avi' } },
];

async function convertWithFallback(
  ff: ReturnType<typeof useFfmpeg>,
  job: Job,
  ctx: JobContext,
  o: ConvertVideoOpts,
): Promise<OutputFile[]> {
  const { keep, ...vo } = o;
  if (keep && vo.format !== 'webm') {
    try {
      return await ff.process(job, ctx, { ...vo, copy: true });
    } catch (e) {
      if (ctx.isCancelled()) throw e;
      ctx.warn('Couldn’t repackage without re-encoding — converted at visually lossless quality instead.');
    }
  } else if (keep) {
    ctx.warn('WebM needs re-encoding — converted at visually lossless quality.');
  }
  return ff.process(job, ctx, { ...vo, copy: false });
}

export function ConvertVideoTask({ takeInitial }: { takeInitial: () => File[] }) {
  const m = useMedia();
  const s = useTaskSettings('video-converter', CONVERT_DEFAULTS);
  const o = s.opts;
  const trim = validateTrim(o);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['video-converter']}
      takeInitial={takeInitial}
      dropHint={VIDEO_HINT}
      inspect={inspectMedia}
      optionsKey={JSON.stringify(o)}
      verb={`Convert to ${o.format.toUpperCase()} ·`}
      noun={['video', 'videos']}
      zipName={`videos-${o.format}`}
      notice={m.notice}
      onFilesAdded={m.durations.onFilesAdded}
      rowMeta={m.durations.rowMeta}
      onCancel={m.ff.onCancel}
      validate={() => trim.error}
      process={(job, ctx) => convertWithFallback(m.ff, job, ctx, o)}
      settings={
        <>
          <PresetCards label="Convert to" presets={CONTAINER_CARDS} value={o.format} onChange={(id) => s.set('format', id as VideoFormat)} />
          <ChoiceGroup
            label="Quality"
            value={o.keep ? 'keep' : 'reencode'}
            onChange={(v) => s.set('keep', v === 'keep')}
            columns={2}
            options={[
              { value: 'keep', label: 'Keep original quality', hint: 'no re-encode · fastest' },
              { value: 'reencode', label: 'Maximum compatibility', hint: 'H.264 + AAC · slower' },
            ]}
          />
          <Summary>
            {o.keep
              ? 'Repackages the video without touching the picture — identical quality, takes seconds. If the format can’t hold the original codec, it re-encodes at visually lossless quality automatically. iPhone (HEVC) videos for older PowerPoint or WhatsApp: choose Maximum compatibility.'
              : `Re-encodes to H.264/AAC at ${qualityLabel(o.crf).toLowerCase()} quality, ${o.resolution === 'original' ? 'original resolution' : `${o.resolution}p`} — plays on virtually any device.`}
          </Summary>
          <Advanced>
            <QualityField crf={o.crf} onChange={(v) => s.set('crf', v)} />
            <div className="grid grid-cols-2 gap-2">
              <ResolutionSelect value={o.resolution} onChange={(v) => s.set('resolution', v)} />
              <FpsSelect value={o.fps} onChange={(v) => s.set('fps', v)} />
            </div>
            {!o.mute && <AudioBitrateSelect value={o.audioBitrate} onChange={(v) => s.set('audioBitrate', v)} />}
            <Toggle checked={o.mute} onChange={(v) => s.set('mute', v)} label="Remove sound" />
            <p className="text-xs text-muted">Resolution, frame rate and quality apply only when re-encoding.</p>
            <TrimFields o={o} set={(k, v) => s.set(k, v)} durations={durList(m.durations.map)} />
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Extract / convert audio ================================ */

const AUDIO_CARDS: PresetDef<VideoOptions>[] = [
  { id: 'mp3', title: 'MP3', outcome: 'Plays everywhere · 320 kbps', values: { format: 'mp3' } },
  { id: 'm4a', title: 'M4A (AAC)', outcome: 'Apple devices · great quality', values: { format: 'm4a' } },
  { id: 'wav', title: 'WAV', badge: 'lossless', outcome: 'Uncompressed · for editing', values: { format: 'wav' } },
  { id: 'flac', title: 'FLAC', badge: 'lossless', outcome: 'Lossless and smaller than WAV', values: { format: 'flac' } },
  { id: 'ogg', title: 'OGG', outcome: 'Open format (Vorbis)', values: { format: 'ogg' } },
  { id: 'opus', title: 'Opus', outcome: 'Best for voice at small sizes', values: { format: 'opus' } },
];
const lossless = (f: OutFormat) => f === 'wav' || f === 'flac';

function AudioTask({ slug, takeInitial, cards }: { slug: TaskSlug; takeInitial: () => File[]; cards: PresetDef<VideoOptions>[] }) {
  const m = useMedia();
  const s = useTaskSettings(slug, { ...BASE, format: 'mp3' as OutFormat });
  const o = s.opts;
  const trim = validateTrim(o);
  const fmt = AUDIO_FORMATS.includes(o.format as AudioFormat) ? o.format : 'mp3';
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG[slug]}
      takeInitial={takeInitial}
      dropHint={slug === 'extract-audio' ? `${VIDEO_HINT} (or audio files)` : AUDIO_HINT}
      inspect={inspectMedia}
      optionsKey={JSON.stringify(o)}
      verb={slug === 'extract-audio' ? `Extract ${fmt.toUpperCase()} from` : `Convert to ${fmt.toUpperCase()} ·`}
      noun={slug === 'extract-audio' ? ['file', 'files'] : ['recording', 'recordings']}
      zipName={`audio-${fmt}`}
      notice={m.notice}
      onFilesAdded={m.durations.onFilesAdded}
      rowMeta={m.durations.rowMeta}
      onCancel={m.ff.onCancel}
      validate={() => trim.error}
      process={(job, ctx) => m.ff.process(job, ctx, { ...o, format: fmt }, { outName: (f) => withExtension(f.name, fmt === 'opus' ? 'opus' : fmt) })}
      settings={
        <>
          <PresetCards label="Save as" presets={cards} value={fmt} onChange={(id) => s.set('format', id as AudioFormat)} />
          {lossless(fmt) ? (
            <Summary>Lossless — the sound is kept exactly (files are larger).</Summary>
          ) : (
            <AudioBitrateSelect value={o.audioBitrate} onChange={(v) => s.set('audioBitrate', v)} />
          )}
          <Advanced>
            <TrimFields o={o} set={(k, v) => s.set(k, v)} durations={durList(m.durations.map)} />
          </Advanced>
        </>
      }
    />
  );
}

export function ExtractAudioTask({ takeInitial }: { takeInitial: () => File[] }) {
  return <AudioTask slug="extract-audio" takeInitial={takeInitial} cards={AUDIO_CARDS.slice(0, 4)} />;
}
export function ConvertAudioTask({ takeInitial }: { takeInitial: () => File[] }) {
  return <AudioTask slug="audio-converter" takeInitial={takeInitial} cards={AUDIO_CARDS} />;
}

/* ================================ Video → GIF ================================ */

const GIF_PRESETS: PresetDef<VideoOptions>[] = [
  { id: 'small', title: 'Small', outcome: '360p · 10 fps · chat & email', values: { format: 'gif', resolution: '360', gifFps: 10 } },
  { id: 'standard', title: 'Standard', outcome: '480p · 12 fps · docs & slides', values: { format: 'gif', resolution: '480', gifFps: 12 } },
  { id: 'sharp', title: 'Sharp', outcome: '720p · 15 fps · large files', values: { format: 'gif', resolution: '720', gifFps: 15 } },
];

export function VideoToGifTask({ takeInitial }: { takeInitial: () => File[] }) {
  const m = useMedia();
  const s = useTaskSettings('video-to-gif', { ...BASE, format: 'gif' as OutFormat, resolution: '480' as const }, GIF_PRESETS, { defaultPreset: 'standard' });
  const o = { ...s.opts, format: 'gif' as OutFormat };
  const trim = validateTrim(o);
  const longest = Math.max(0, ...durList(m.durations.map));
  const clip = trim.duration ?? (longest ? longest - (trim.start ?? 0) : 0);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['video-to-gif']}
      takeInitial={takeInitial}
      dropHint={`${VIDEO_HINT} · keep clips short (a few seconds)`}
      inspect={inspectMedia}
      optionsKey={JSON.stringify(o)}
      verb="Make GIF from"
      noun={['video', 'videos']}
      zipName="gifs"
      notice={m.notice}
      onFilesAdded={m.durations.onFilesAdded}
      rowMeta={m.durations.rowMeta}
      onCancel={m.ff.onCancel}
      validate={() => trim.error}
      process={(job, ctx) => m.ff.process(job, ctx, o)}
      settings={
        <>
          <PresetCards presets={GIF_PRESETS} value={s.preset} onChange={s.selectPreset} columns={1} custom={{ outcome: `${s.custom.resolution === 'original' ? 480 : s.custom.resolution}p · ${s.custom.gifFps} fps` }} />
          <TrimFields o={o} set={(k, v) => s.set(k, v)} durations={durList(m.durations.map)} prominent />
          {clip > 15 && (
            <Note tone="warning" icon={<AlertTriangle />}>
              GIFs over ~15 seconds get very large and slow to create. Set an end time to keep just the part you need.
            </Note>
          )}
          <Advanced>
            <div className="grid grid-cols-2 gap-2">
              <ResolutionSelect value={o.resolution} onChange={(v) => s.set('resolution', v)} gif />
              <Field label="Smoothness">
                <Select value={String(o.gifFps)} onChange={(e) => s.set('gifFps', Number(e.target.value))}>
                  {[5, 8, 10, 12, 15, 20, 24, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} fps
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="text-xs text-muted">GIFs have no sound and use 256 colours; for long or high-quality loops, an MP4 is far smaller.</p>
          </Advanced>
        </>
      }
    />
  );
}

/* ================================ Trim ================================ */

interface TrimOpts extends VideoOptions {
  precise: boolean;
}
const TRIM_DEFAULTS: TrimOpts = { ...BASE, precise: false };

function trimFormat(f: File): OutFormat {
  const ext = extOf(f.name);
  if ((VIDEO_FORMATS as string[]).includes(ext) && ext !== 'gif') return ext as VideoFormat;
  if ((AUDIO_FORMATS as string[]).includes(ext)) return ext as AudioFormat;
  if (ext === 'm4v') return 'mp4';
  return mediaKind(f) === 'audio' ? 'm4a' : 'mp4';
}

export function TrimVideoTask({ takeInitial }: { takeInitial: () => File[] }) {
  const m = useMedia();
  const s = useTaskSettings('trim-video', TRIM_DEFAULTS);
  const o = s.opts;
  const trim = validateTrim(o);
  return (
    <Workspace
      mode="batch"
      task={TASK_BY_SLUG['trim-video']}
      takeInitial={takeInitial}
      dropHint={`${VIDEO_HINT} · audio files too`}
      inspect={inspectMedia}
      optionsKey={JSON.stringify(o)}
      verb="Trim"
      noun={['file', 'files']}
      zipName="trimmed"
      notice={m.notice}
      onFilesAdded={m.durations.onFilesAdded}
      rowMeta={m.durations.rowMeta}
      onCancel={m.ff.onCancel}
      validate={() => trim.error ?? (!o.trimStart.trim() && !o.trimEnd.trim() ? 'Enter a start or end time.' : undefined)}
      process={async (job, ctx) => {
        const { precise, ...vo } = o;
        const format = trimFormat(job.file);
        const name = (f: File) => withExtension(f.name.replace(/(\.[^.]+)$/, '-trimmed$1'), format);
        if (!precise) {
          try {
            return await m.ff.process(job, ctx, { ...vo, format, copy: true }, { outName: name });
          } catch (e) {
            if (ctx.isCancelled()) throw e;
            ctx.warn('Fast cut wasn’t possible for this file — re-encoded at visually lossless quality.');
          }
        }
        return m.ff.process(job, ctx, { ...vo, format: format === 'avi' ? 'mp4' : format, copy: false }, { outName: name });
      }}
      settings={
        <>
          <TrimFields o={o} set={(k, v) => s.set(k, v)} durations={durList(m.durations.map)} prominent />
          <ChoiceGroup
            label="Cut"
            value={o.precise ? 'precise' : 'fast'}
            onChange={(v) => s.set('precise', v === 'precise')}
            columns={2}
            options={[
              { value: 'fast', label: 'Fast, original quality', hint: 'snaps to nearest keyframe' },
              { value: 'precise', label: 'Frame-accurate', hint: 're-encodes · slower' },
            ]}
          />
          <Summary>
            {o.precise
              ? 'Cuts exactly at your times and re-encodes at visually lossless quality.'
              : 'No re-encoding — identical quality, takes seconds. The cut may start up to a couple of seconds early.'}
          </Summary>
          <Advanced>
            <Toggle checked={o.mute} onChange={(v) => s.set('mute', v)} label="Remove sound" />
            <p className="text-xs text-muted">The file keeps its original format (MP4 stays MP4, MOV stays MOV).</p>
          </Advanced>
          <Note icon={<Info />}>Tip: play the clip in any player to find the times you need.</Note>
        </>
      }
    />
  );
}

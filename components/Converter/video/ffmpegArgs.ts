export type VideoFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi' | 'gif';
export type AudioFormat = 'mp3' | 'wav' | 'm4a' | 'ogg' | 'flac' | 'opus';
export type OutFormat = VideoFormat | AudioFormat;

export const VIDEO_FORMATS: VideoFormat[] = ['mp4', 'webm', 'mov', 'mkv', 'avi', 'gif'];
export const AUDIO_FORMATS: AudioFormat[] = ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'opus'];

export const MIME: Record<OutFormat, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  opus: 'audio/ogg',
};

export const isAudioFormat = (f: OutFormat): f is AudioFormat => (AUDIO_FORMATS as string[]).includes(f);

export type Resolution = 'original' | '2160' | '1440' | '1080' | '720' | '480' | '360' | '240';
export type Preset = 'ultrafast' | 'veryfast' | 'medium';

export interface VideoOptions {
  format: OutFormat;
  resolution: Resolution;
  /** x264-style CRF 18 (best) – 40 (smallest); mapped for other encoders. */
  crf: number;
  preset: Preset;
  fps: 'original' | '60' | '30' | '24' | '15' | '10';
  gifFps: number;
  trimStart: string;
  trimEnd: string;
  mute: boolean;
  /** Stream copy (remux) without re-encoding. */
  copy: boolean;
  audioBitrate: '96k' | '128k' | '192k' | '256k' | '320k';
  /** Optional video bitrate ceiling in kbit/s (used for "fit under N MB"). The quality setting still applies below it. */
  maxKbps?: number | null;
}

/** "90", "1:30", "01:02:03.5" → seconds; "" → null; invalid → NaN */
export function parseTime(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return NaN;
  return t.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

export function formatSeconds(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec - h * 3600 - m * 60;
  const ss = s.toFixed(2).padStart(5, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function validateTrim(o: VideoOptions): { start: number | null; duration: number | null; error?: string } {
  const start = parseTime(o.trimStart);
  const end = parseTime(o.trimEnd);
  if (Number.isNaN(start)) return { start: null, duration: null, error: 'Trim start must be seconds or mm:ss (e.g. 75 or 1:15).' };
  if (Number.isNaN(end)) return { start: null, duration: null, error: 'Trim end must be seconds or mm:ss (e.g. 90 or 1:30).' };
  if (end !== null && end <= (start ?? 0)) return { start: null, duration: null, error: 'Trim end must be after trim start.' };
  return { start, duration: end !== null ? end - (start ?? 0) : null };
}

const even = 'trunc(iw/2)*2:trunc(ih/2)*2';

function scaleFilter(res: Resolution, forGif: boolean): string | null {
  if (res === 'original') return forGif ? null : `scale=${even}`;
  // never upscale; keep width even
  return forGif ? `scale=-1:'min(${res},ih)':flags=lanczos` : `scale=-2:'min(${res},ih)'`;
}

/** Build ffmpeg args for one file. */
export function buildArgs(input: string, output: string, o: VideoOptions, inputIsAudio: boolean): string[] {
  const { start, duration } = validateTrim(o);
  const args: string[] = [];
  if (start) args.push('-ss', String(start));
  args.push('-i', input);
  if (duration) args.push('-t', String(duration));
  const f = o.format;

  if (isAudioFormat(f)) {
    args.push('-vn', '-map', '0:a:0?');
    switch (f) {
      case 'mp3':
        args.push('-c:a', 'libmp3lame', '-b:a', o.audioBitrate);
        break;
      case 'wav':
        args.push('-c:a', 'pcm_s16le');
        break;
      case 'm4a':
        args.push('-c:a', 'aac', '-b:a', o.audioBitrate, '-movflags', '+faststart');
        break;
      case 'ogg':
        args.push('-c:a', 'libvorbis', '-b:a', o.audioBitrate);
        break;
      case 'flac':
        args.push('-c:a', 'flac');
        break;
      case 'opus':
        args.push('-c:a', 'libopus', '-b:a', o.audioBitrate, '-f', 'ogg');
        break;
    }
    args.push(output);
    return args;
  }

  if (inputIsAudio) throw new Error('This is an audio file — choose an audio output format (MP3, WAV, AAC…).');

  if (f === 'gif') {
    const fps = Math.max(1, Math.min(30, o.gifFps));
    const scale = scaleFilter(o.resolution === 'original' ? '480' : o.resolution, true);
    const chain = [`fps=${fps}`, scale].filter(Boolean).join(',');
    args.push('-filter_complex', `[0:v:0]${chain},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`);
    args.push('-loop', '0', '-an', output);
    return args;
  }

  if (o.copy) {
    args.push('-map', '0:v:0?');
    if (!o.mute) args.push('-map', '0:a?');
    args.push('-c', 'copy');
    if (o.mute) args.push('-an');
    if (f === 'mp4' || f === 'mov') args.push('-movflags', '+faststart');
    args.push(output);
    return args;
  }

  const vf: string[] = [];
  const scale = scaleFilter(o.resolution, false);
  if (scale) vf.push(scale);
  if (o.fps !== 'original') vf.push(`fps=${o.fps}`);
  args.push('-map', '0:v:0');
  if (!o.mute) args.push('-map', '0:a:0?');
  if (vf.length) args.push('-vf', vf.join(','));

  const crf = Math.round(o.crf);
  const cap = o.maxKbps && o.maxKbps > 0 ? Math.max(50, Math.round(o.maxKbps)) : null;
  const vbv = cap ? ['-maxrate', `${cap}k`, '-bufsize', `${cap * 2}k`] : [];
  switch (f) {
    case 'mp4':
    case 'mov':
    case 'mkv':
      args.push('-c:v', 'libx264', '-preset', o.preset, '-crf', String(crf), ...vbv, '-pix_fmt', 'yuv420p');
      if (!o.mute) args.push('-c:a', 'aac', '-b:a', o.audioBitrate);
      if (f !== 'mkv') args.push('-movflags', '+faststart');
      break;
    case 'webm': {
      // VP8 is far faster than VP9 in wasm; CRF needs a bitrate ceiling.
      const vpx = Math.max(4, Math.min(63, crf - 8));
      args.push('-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', o.preset === 'medium' ? '4' : '8');
      args.push('-crf', String(vpx), '-b:v', cap ? `${cap}k` : '8M', '-pix_fmt', 'yuv420p');
      if (!o.mute) args.push('-c:a', 'libvorbis', '-b:a', o.audioBitrate);
      break;
    }
    case 'avi': {
      const q = Math.max(2, Math.min(20, Math.round(2 + ((crf - 18) * 12) / 22)));
      if (cap) args.push('-c:v', 'mpeg4', '-b:v', `${cap}k`, ...vbv, '-vtag', 'xvid');
      else args.push('-c:v', 'mpeg4', '-q:v', String(q), '-vtag', 'xvid');
      if (!o.mute) args.push('-c:a', 'libmp3lame', '-b:a', o.audioBitrate);
      break;
    }
  }
  if (o.mute) args.push('-an');
  args.push(output);
  return args;
}

const VIDEO_EXT = /\.(mp4|m4v|mov|qt|mkv|webm|avi|wmv|flv|3gp|3g2|mpe?g|ts|mts|m2ts|ogv|vob)$/i;
const AUDIO_EXT = /\.(mp3|wav|aac|m4a|ogg|oga|opus|flac|wma|amr|aiff?|alac|weba)$/i;

export function mediaKind(file: File): 'video' | 'audio' | null {
  if (file.type.startsWith('video/') || VIDEO_EXT.test(file.name)) return 'video';
  if (file.type.startsWith('audio/') || AUDIO_EXT.test(file.name)) return 'audio';
  return null;
}

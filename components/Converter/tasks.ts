/** Task registry: plain-language tools, file-type detection and drop routing. No heavy imports here. */
import {
  AudioLines,
  Combine,
  FileImage,
  FileSpreadsheet,
  FileType2,
  Film,
  Images,
  Minimize2,
  Music,
  Repeat,
  Scaling,
  Scissors,
  Sparkles,
  Type,
  type LucideIcon,
} from 'lucide-react';

export type Group = 'image' | 'docs' | 'video';
export type Kind = 'image' | 'pdf' | 'video' | 'audio' | 'sheet' | 'text' | 'unknown';

export const TASK_SLUGS = [
  'compress-image',
  'image-converter',
  'resize-image',
  'jpg-to-pdf',
  'compress-pdf',
  'merge-pdf',
  'split-pdf',
  'pdf-to-jpg',
  'pdf-to-text',
  'excel-to-csv',
  'text-to-pdf',
  'compress-video',
  'video-converter',
  'extract-audio',
  'video-to-gif',
  'trim-video',
  'audio-converter',
] as const;
export type TaskSlug = (typeof TASK_SLUGS)[number];
export const isTaskSlug = (v: string | null | undefined): v is TaskSlug => !!v && (TASK_SLUGS as readonly string[]).includes(v);

export interface TaskMeta {
  slug: TaskSlug;
  group: Group;
  title: string;
  /** One line: the outcome, in plain words. */
  blurb: string;
  icon: LucideIcon;
  /** Input kinds this task accepts. */
  inputs: Kind[];
  /** Short list shown on the card. */
  formats: string;
}

export const GROUPS: { id: Group; title: string; blurb: string }[] = [
  { id: 'image', title: 'Images', blurb: 'Photos, screenshots, logos' },
  { id: 'docs', title: 'PDF & documents', blurb: 'Scans, certificates, paperwork, spreadsheets' },
  { id: 'video', title: 'Video & audio', blurb: 'Clips, recordings, voice notes' },
];

export const TASKS: TaskMeta[] = [
  { slug: 'compress-image', group: 'image', title: 'Compress image', blurb: 'Shrink photos for web, email or upload limits', icon: Minimize2, inputs: ['image'], formats: 'JPG · PNG · WebP · HEIC' },
  { slug: 'image-converter', group: 'image', title: 'Convert image', blurb: 'HEIC/PNG/WebP → JPG, PNG, WebP, ICO, PDF', icon: Repeat, inputs: ['image'], formats: 'Any image format' },
  { slug: 'resize-image', group: 'image', title: 'Resize & rotate image', blurb: 'Exact pixels, percent, rotate or flip', icon: Scaling, inputs: ['image'], formats: 'Any image format' },
  { slug: 'jpg-to-pdf', group: 'image', title: 'Images → PDF', blurb: 'Combine photos or scans into one PDF', icon: FileImage, inputs: ['image'], formats: 'JPG · PNG · HEIC → PDF' },

  { slug: 'compress-pdf', group: 'docs', title: 'Compress PDF', blurb: 'Make a PDF small enough to email or upload', icon: Minimize2, inputs: ['pdf'], formats: 'PDF' },
  { slug: 'merge-pdf', group: 'docs', title: 'Merge PDFs', blurb: 'Join several PDFs in the order you choose', icon: Combine, inputs: ['pdf'], formats: 'PDF' },
  { slug: 'split-pdf', group: 'docs', title: 'Split / extract pages', blurb: 'Pull out pages or split into separate files', icon: Scissors, inputs: ['pdf'], formats: 'PDF' },
  { slug: 'pdf-to-jpg', group: 'docs', title: 'PDF → JPG / PNG', blurb: 'Turn pages into images for slides or sharing', icon: Images, inputs: ['pdf'], formats: 'PDF → JPG · PNG' },
  { slug: 'pdf-to-text', group: 'docs', title: 'PDF → Text', blurb: 'Copy out the text of a PDF', icon: Type, inputs: ['pdf'], formats: 'PDF → TXT' },
  { slug: 'excel-to-csv', group: 'docs', title: 'Excel ↔ CSV', blurb: 'Excel to CSV and back, plus JSON and ODS', icon: FileSpreadsheet, inputs: ['sheet'], formats: 'XLSX · XLS · CSV · ODS' },
  { slug: 'text-to-pdf', group: 'docs', title: 'Text → PDF', blurb: 'Plain text, Markdown or HTML to a clean PDF', icon: FileType2, inputs: ['text'], formats: 'TXT · MD · HTML' },

  { slug: 'compress-video', group: 'video', title: 'Compress video', blurb: 'Fit WhatsApp, email or a size limit', icon: Minimize2, inputs: ['video'], formats: 'MP4 · MOV · MKV · WebM' },
  { slug: 'video-converter', group: 'video', title: 'Convert video', blurb: 'Any video → MP4 that plays everywhere', icon: Film, inputs: ['video'], formats: 'MOV · MKV · AVI · WebM → MP4' },
  { slug: 'extract-audio', group: 'video', title: 'Extract audio (MP3)', blurb: 'Save the sound track of a video', icon: AudioLines, inputs: ['video', 'audio'], formats: 'Video → MP3 · M4A · WAV' },
  { slug: 'video-to-gif', group: 'video', title: 'Video → GIF', blurb: 'Short looping animation from a clip', icon: Sparkles, inputs: ['video'], formats: 'Video → GIF' },
  { slug: 'trim-video', group: 'video', title: 'Trim video', blurb: 'Keep just the part you need', icon: Scissors, inputs: ['video', 'audio'], formats: 'Video or audio' },
  { slug: 'audio-converter', group: 'video', title: 'Convert audio', blurb: 'Voice notes and recordings → MP3, M4A, WAV', icon: Music, inputs: ['audio'], formats: 'M4A · WAV · OGG · OPUS · AMR' },
];

export const TASK_BY_SLUG = Object.fromEntries(TASKS.map((t) => [t.slug, t])) as Record<TaskSlug, TaskMeta>;

/** Old `/converter?tab=docs&tool=…` links. */
export const LEGACY_TOOL: Record<string, TaskSlug> = {
  img2pdf: 'jpg-to-pdf',
  pdf2img: 'pdf-to-jpg',
  merge: 'merge-pdf',
  split: 'split-pdf',
  compress: 'compress-pdf',
  pdf2txt: 'pdf-to-text',
  sheet: 'excel-to-csv',
  txt2pdf: 'text-to-pdf',
};
export const LEGACY_TAB: Record<string, Group> = { image: 'image', video: 'video', docs: 'docs' };

/* ------------------------------ file kinds ------------------------------ */

const IMAGE_EXT = /\.(png|jpe?g|jfif|pjpeg|webp|avif|gif|bmp|ico|svg|heic|heif|tiff?)$/i;
const VIDEO_EXT = /\.(mp4|m4v|mov|qt|mkv|webm|avi|wmv|flv|3gp|3g2|mpe?g|ts|mts|m2ts|ogv|vob)$/i;
const AUDIO_EXT = /\.(mp3|wav|aac|m4a|ogg|oga|opus|flac|wma|amr|aiff?|alac|weba)$/i;
const SHEET_EXT = /\.(xlsx|xlsm|xls|ods|csv|tsv|json)$/i;
const TEXT_EXT = /\.(txt|text|log|md|markdown|html?)$/i;

export function fileKind(f: File): Kind {
  const t = f.type;
  if (t === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
  if (SHEET_EXT.test(f.name) || /spreadsheet|ms-excel|text\/csv/.test(t)) return 'sheet';
  if (t.startsWith('image/') || IMAGE_EXT.test(f.name)) return 'image';
  if (VIDEO_EXT.test(f.name) || t.startsWith('video/')) return 'video';
  if (AUDIO_EXT.test(f.name) || t.startsWith('audio/')) return 'audio';
  if (TEXT_EXT.test(f.name) || t.startsWith('text/')) return 'text';
  return 'unknown';
}

/** A plain-words reason a file can't be handled anywhere in the converter. */
export function unsupportedReason(f: File): string {
  const n = f.name.toLowerCase();
  if (/\.(docx?|rtf|odt|pages)$/.test(n))
    return 'Word documents can’t be converted in the browser. In Word choose File → Save As → PDF, then use the PDF tools here.';
  if (/\.(pptx?|key|odp)$/.test(n))
    return 'PowerPoint files can’t be converted in the browser. In PowerPoint choose File → Export → PDF (or Save As → JPEG for slide images).';
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return 'Archives aren’t supported. Unzip it first, then drop the files inside.';
  if (/\.(psd|ai|eps|indd|cdr|raw|cr2|nef|arw|dng)$/.test(n))
    return 'Design and camera-RAW files can’t be decoded in the browser. Export as PNG or JPG from the original app first.';
  return 'This file type isn’t supported.';
}

export function accepts(task: TaskMeta, f: File) {
  return task.inputs.includes(fileKind(f));
}

/** Plain explanation for a file that a given task can't take. */
export function rejectFor(task: TaskMeta, f: File): string | undefined {
  if (accepts(task, f)) return undefined;
  const k = fileKind(f);
  if (k === 'unknown') return unsupportedReason(f);
  const need: Record<Kind, string> = {
    image: 'an image',
    pdf: 'a PDF',
    video: 'a video',
    audio: 'an audio file',
    sheet: 'a spreadsheet',
    text: 'a text file',
    unknown: 'a supported file',
  };
  const want = task.inputs.map((i) => need[i]).join(' or ');
  const better = DEFAULT_TASK[k];
  return `This tool needs ${want}.${better && better !== task.slug ? ` Try “${TASK_BY_SLUG[better].title}” for this file.` : ''}`;
}

const DEFAULT_TASK: Record<Kind, TaskSlug | null> = {
  image: 'image-converter',
  pdf: 'compress-pdf',
  video: 'compress-video',
  audio: 'audio-converter',
  sheet: 'excel-to-csv',
  text: 'text-to-pdf',
  unknown: null,
};

export const PDF_CHOICES: TaskSlug[] = ['compress-pdf', 'split-pdf', 'pdf-to-jpg', 'pdf-to-text', 'merge-pdf'];

export type Route =
  | { type: 'task'; slug: TaskSlug; files: File[]; skipped: { file: File; reason: string }[] }
  | { type: 'choose'; options: { slug: TaskSlug; files: File[]; note: string }[]; skipped: { file: File; reason: string }[] }
  | { type: 'none'; skipped: { file: File; reason: string }[] };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Pick the most likely task for a set of dropped files. */
export function routeFiles(files: File[]): Route {
  const byKind = new Map<Kind, File[]>();
  const skipped: { file: File; reason: string }[] = [];
  for (const f of files) {
    const k = fileKind(f);
    if (k === 'unknown') skipped.push({ file: f, reason: unsupportedReason(f) });
    else byKind.set(k, [...(byKind.get(k) ?? []), f]);
  }
  const kinds = [...byKind.keys()];
  if (!kinds.length) return { type: 'none', skipped };

  if (kinds.length === 1) {
    const k = kinds[0];
    const list = byKind.get(k)!;
    if (k === 'pdf') {
      if (list.length > 1) return { type: 'task', slug: 'merge-pdf', files: list, skipped };
      return {
        type: 'choose',
        skipped,
        options: PDF_CHOICES.map((slug) => ({ slug, files: list, note: TASK_BY_SLUG[slug].blurb })),
      };
    }
    return { type: 'task', slug: DEFAULT_TASK[k]!, files: list, skipped };
  }

  // Mixed: offer one sensible task per kind.
  const options: { slug: TaskSlug; files: File[]; note: string }[] = [];
  const imgs = byKind.get('image');
  const pdfs = byKind.get('pdf');
  for (const [k, list] of byKind) {
    let slug = DEFAULT_TASK[k]!;
    if (k === 'pdf' && list.length > 1) slug = 'merge-pdf';
    options.push({ slug, files: list, note: `Uses the ${plural(list.length, k === 'pdf' ? 'PDF' : k === 'sheet' ? 'spreadsheet' : `${k} file`)}` });
  }
  if (imgs && imgs.length > 1) options.push({ slug: 'jpg-to-pdf', files: imgs, note: `Combine the ${plural(imgs.length, 'image')} into one PDF` });
  if (pdfs) options.push({ slug: 'compress-pdf', files: pdfs, note: `Compress the ${plural(pdfs.length, 'PDF')}` });
  const seen = new Set<string>();
  return {
    type: 'choose',
    skipped,
    options: options.filter((o) => (seen.has(o.slug) ? false : (seen.add(o.slug), true))),
  };
}

/* ------------------------------ public registry (SEO landing pages) ------------------------------ */

const ACCEPT: Record<Kind, string[]> = {
  image: ['image/*', '.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp', '.svg', '.ico', '.heic', '.heif', '.tif', '.tiff'],
  pdf: ['application/pdf', '.pdf'],
  video: ['video/*', '.mp4', '.m4v', '.mov', '.mkv', '.webm', '.avi', '.wmv', '.flv', '.3gp', '.mpg', '.mpeg', '.ts', '.mts'],
  audio: ['audio/*', '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.wma', '.amr', '.aiff'],
  sheet: ['.xlsx', '.xls', '.xlsm', '.ods', '.csv', '.tsv', '.json'],
  text: ['text/plain', '.txt', '.md', '.markdown', '.html', '.htm'],
  unknown: [],
};
const PUBLIC_GROUP: Record<Group, 'image' | 'pdf' | 'media'> = { image: 'image', docs: 'pdf', video: 'media' };

export interface ConverterTaskInfo {
  slug: TaskSlug;
  title: string;
  group: 'image' | 'pdf' | 'media';
  short: string;
  /** Extensions and MIME patterns the task accepts. */
  accept: string[];
}

/** Import this from landing pages: `import { CONVERTER_TASKS } from '@/components/Converter/tasks'`. */
export const CONVERTER_TASKS: ConverterTaskInfo[] = TASKS.map((t) => ({
  slug: t.slug,
  title: t.title,
  group: PUBLIC_GROUP[t.group],
  short: t.blurb,
  accept: [...new Set(t.inputs.flatMap((k) => ACCEPT[k]))],
}));

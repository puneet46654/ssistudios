// Configurable certificate templates: types, built-in defaults, validation and text resolution.
// Shared by the browser (generator, editor) and the server (settings API).
import { normalizeDoi } from './types';

export type TemplateId = 'training' | 'proctorship';
export const TEMPLATE_IDS: TemplateId[] = ['training', 'proctorship'];

export type FieldSource = 'name' | 'hospital' | 'doi' | 'certificateNo' | 'static';
export type Align = 'left' | 'center' | 'right';
export type Transform = 'none' | 'uppercase' | 'titlecase';
export type DateFormat = 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'D MMMM YYYY' | 'MMMM D, YYYY';

export const FONTS = {
  'sora-regular': { label: 'Sora Regular', file: '/fonts/Sora-Regular.ttf' },
  'sora-medium': { label: 'Sora Medium', file: '/fonts/Sora-Medium.ttf' },
  'sora-semibold': { label: 'Sora SemiBold', file: '/fonts/Sora-SemiBold.ttf' },
  'poppins-regular': { label: 'Poppins Regular', file: '/fonts/Poppins-Regular.ttf' },
  'poppins-medium': { label: 'Poppins Medium', file: '/fonts/Poppins-Medium.ttf' },
  'poppins-semibold': { label: 'Poppins SemiBold', file: '/fonts/Poppins-SemiBold.ttf' },
  manrope: { label: 'Manrope', file: '/fonts/Manrope-VariableFont_wght.ttf' },
  'bebas-neue': { label: 'Bebas Neue', file: '/fonts/BebasNeue-Regular.ttf' },
} as const;
export type FontId = keyof typeof FONTS;
export const FONT_IDS = Object.keys(FONTS) as FontId[];

export const SOURCES: { value: FieldSource; label: string }[] = [
  { value: 'name', label: 'Recipient name' },
  { value: 'hospital', label: 'Hospital' },
  { value: 'doi', label: 'Date of issue' },
  { value: 'certificateNo', label: 'Certificate No.' },
  { value: 'static', label: 'Fixed text' },
];
export const DATE_FORMATS: DateFormat[] = ['DD/MM/YYYY', 'DD-MM-YYYY', 'D MMMM YYYY', 'MMMM D, YYYY'];

export interface TextField {
  id: string;
  kind: 'text';
  label: string;
  source: FieldSource;
  /** Fixed text for `static`; fallback when the record value is empty otherwise. */
  text: string;
  prefix: string;
  suffix: string;
  x: number;
  y: number;
  align: Align;
  font: FontId;
  size: number;
  /** Auto-shrink down to this size to fit maxWidth. */
  minSize: number;
  /** 0 = no limit */
  maxWidth: number;
  color: string;
  transform: Transform;
  dateFormat: DateFormat;
  visible: boolean;
}

/** Solid box, e.g. a white-out to cover text printed on the template. Drawn beneath all text. */
export interface RectField {
  id: string;
  kind: 'rect';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  visible: boolean;
}

export type TemplateField = TextField | RectField;

export interface TemplateConfig {
  id: TemplateId;
  label: string;
  description: string;
  file: string;
  /** Tokens: {name} {hospital} {certificateNo} {doi} */
  filenamePattern: string;
  fields: TemplateField[];
  /** True when the team has saved changes over the built-in defaults. */
  customized?: boolean;
}

export interface TemplateSettings {
  defaultTemplate: TemplateId;
  templates: Record<TemplateId, TemplateConfig>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CertificateRecord {
  name: string;
  hospital?: string;
  doi?: string;
  certificateNo?: string;
}

// ---------- Built-in defaults (A4 landscape: 841.89 x 595.28 pt, origin bottom-left) ----------

export const PAGE = { width: 841.89, height: 595.28 };
const CX = PAGE.width / 2;

function text(p: Partial<TextField> & Pick<TextField, 'id' | 'label' | 'source' | 'x' | 'y' | 'size'>): TextField {
  return {
    kind: 'text',
    text: '',
    prefix: '',
    suffix: '',
    align: 'left',
    font: 'sora-semibold',
    minSize: p.size,
    maxWidth: 0,
    color: '#000000',
    transform: 'none',
    dateFormat: 'DD/MM/YYYY',
    visible: true,
    ...p,
  };
}

const BUILTIN: Record<TemplateId, Omit<TemplateConfig, 'customized'>> = {
  training: {
    id: 'training',
    label: 'Training',
    description: 'Certificate of Training — Robotic Training Program',
    file: '/certificates/certificate2.pdf',
    filenamePattern: '{name}_{hospital}',
    fields: [
      text({ id: 'name', label: 'Recipient name', source: 'name', x: CX, y: 344, align: 'center', size: 18, minSize: 14, maxWidth: PAGE.width - 170 }),
      text({ id: 'hospital', label: 'Hospital', source: 'hospital', x: CX, y: 315, align: 'center', font: 'sora-regular', size: 8, minSize: 6.5, maxWidth: PAGE.width - 190 }),
      text({ id: 'doi', label: 'Date of issue', source: 'doi', x: 141, y: 80, size: 7, maxWidth: 110 }),
      text({ id: 'certificateNo', label: 'Certificate No.', source: 'certificateNo', x: 469, y: 157, size: 7, minSize: 5.5, maxWidth: PAGE.width - 469 - 70 }),
    ],
  },
  proctorship: {
    id: 'proctorship',
    label: 'Proctorship',
    description: 'Certificate of Proctorship — Proctor & Mentor Program',
    file: '/certificates/proctorship-v3.pdf',
    filenamePattern: '{name}_{hospital}',
    fields: [
      text({ id: 'name', label: 'Recipient name', source: 'name', x: 421, y: 346, align: 'center', size: 22, minSize: 14, maxWidth: PAGE.width - 170 }),
      text({ id: 'hospital', label: 'Hospital', source: 'hospital', x: 421, y: 322, align: 'center', font: 'sora-regular', size: 10, minSize: 6.5, maxWidth: PAGE.width - 190 }),
      text({ id: 'doi', label: 'Date of issue', source: 'doi', x: 143, y: 82.5, size: 8.5, minSize: 7, maxWidth: 92 }),
      text({ id: 'certificateNo', label: 'Certificate No.', source: 'certificateNo', x: 467, y: 189.5, size: 8.5, minSize: 5.5, maxWidth: 300 }),
    ],
  },
};

export function builtinTemplate(id: TemplateId): TemplateConfig {
  return structuredClone({ ...BUILTIN[id], customized: false });
}

export function builtinSettings(): TemplateSettings {
  return {
    defaultTemplate: 'training',
    templates: Object.fromEntries(TEMPLATE_IDS.map((id) => [id, builtinTemplate(id)])) as Record<TemplateId, TemplateConfig>,
  };
}

/** Merge saved overrides over the built-ins. */
export function mergeSettings(saved: {
  defaultTemplate?: string;
  overrides?: Partial<Record<string, { fields?: unknown; filenamePattern?: unknown }>>;
  updatedAt?: Date | string;
  updatedBy?: string;
} | null): TemplateSettings {
  const s = builtinSettings();
  if (!saved) return s;
  if (isTemplateId(saved.defaultTemplate)) s.defaultTemplate = saved.defaultTemplate;
  for (const id of TEMPLATE_IDS) {
    const o = saved.overrides?.[id];
    if (!o) continue;
    const fields = sanitizeFields(o.fields);
    if (fields) s.templates[id].fields = fields;
    if (typeof o.filenamePattern === 'string' && o.filenamePattern.trim()) s.templates[id].filenamePattern = o.filenamePattern.trim().slice(0, 120);
    s.templates[id].customized = true;
  }
  if (saved.updatedAt) s.updatedAt = new Date(saved.updatedAt).toISOString();
  if (saved.updatedBy) s.updatedBy = saved.updatedBy;
  return s;
}

// ---------- Validation ----------

export const isTemplateId = (v: unknown): v is TemplateId => typeof v === 'string' && (TEMPLATE_IDS as string[]).includes(v);

const HEX_RE = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, min: number, max: number, def: number) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : def;
};
const str = (v: unknown, max: number, def = '') => (typeof v === 'string' ? v.slice(0, max) : def);
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => ((list as readonly string[]).includes(v as string) ? (v as T) : def);

export const MAX_FIELDS = 40;

/** Returns cleaned fields, or null if the input is not an array. Never throws. */
export function sanitizeFields(input: unknown): TemplateField[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: TemplateField[] = [];
  for (const raw of input.slice(0, MAX_FIELDS)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    let id = str(r.id, 40).replace(/[^\w-]/g, '') || `f${out.length}`;
    while (seen.has(id)) id += '_';
    seen.add(id);
    const color = HEX_RE.test(String(r.color)) ? String(r.color).toLowerCase() : '#000000';
    const visible = r.visible !== false;
    if (r.kind === 'rect') {
      out.push({
        id,
        kind: 'rect',
        label: str(r.label, 60, 'Box') || 'Box',
        x: num(r.x, -50, 900, 0),
        y: num(r.y, -50, 650, 0),
        w: num(r.w, 0, 900, 100),
        h: num(r.h, 0, 650, 20),
        color: HEX_RE.test(String(r.color)) ? String(r.color).toLowerCase() : '#ffffff',
        visible,
      });
      continue;
    }
    const size = num(r.size, 2, 120, 12);
    out.push({
      id,
      kind: 'text',
      label: str(r.label, 60, 'Text') || 'Text',
      source: oneOf(r.source, ['name', 'hospital', 'doi', 'certificateNo', 'static'] as const, 'static'),
      text: str(r.text, 500),
      prefix: str(r.prefix, 100),
      suffix: str(r.suffix, 100),
      x: num(r.x, -50, 900, 0),
      y: num(r.y, -50, 650, 0),
      align: oneOf(r.align, ['left', 'center', 'right'] as const, 'left'),
      font: oneOf(r.font, FONT_IDS, 'sora-regular'),
      size,
      minSize: Math.min(size, num(r.minSize, 2, 120, size)),
      maxWidth: num(r.maxWidth, 0, 900, 0),
      color,
      transform: oneOf(r.transform, ['none', 'uppercase', 'titlecase'] as const, 'none'),
      dateFormat: oneOf(r.dateFormat, DATE_FORMATS, 'DD/MM/YYYY'),
      visible,
    });
  }
  return out;
}

// ---------- Text resolution ----------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** DD-MM-YYYY -> chosen format. Unparseable input is returned as-is. */
export function formatDoi(doi: string, fmt: DateFormat): string {
  const n = normalizeDoi(doi);
  if (!n) return doi.trim();
  const [d, mo, y] = [parseInt(n.slice(0, 2), 10), parseInt(n.slice(3, 5), 10), n.slice(6)];
  const dd = String(d).padStart(2, '0');
  const mm = String(mo).padStart(2, '0');
  const month = MONTHS[mo - 1] ?? mm;
  switch (fmt) {
    case 'DD-MM-YYYY':
      return `${dd}-${mm}-${y}`;
    case 'D MMMM YYYY':
      return `${d} ${month} ${y}`;
    case 'MMMM D, YYYY':
      return `${month} ${d}, ${y}`;
    default:
      return `${dd}/${mm}/${y}`;
  }
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s.,()'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

/** The exact string a text field draws for a record ('' = draw nothing). */
export function resolveFieldText(field: TextField, rec: CertificateRecord): string {
  let value = field.source === 'static' ? field.text : String(rec[field.source] ?? '').trim() || field.text;
  if (!value.trim()) return '';
  if (field.source === 'doi') value = formatDoi(value, field.dateFormat);
  if (field.transform === 'uppercase') value = value.toUpperCase();
  else if (field.transform === 'titlecase') value = titleCase(value);
  return `${field.prefix}${value}${field.suffix}`;
}

/**
 * Shared text layout used by BOTH the PDF generator and the live editor preview,
 * so what you see while editing is exactly what gets printed.
 * `widthAt(size)` returns the text width in points at the given font size.
 */
export function layoutText(f: TextField, widthAt: (size: number) => number) {
  let size = f.size;
  if (f.maxWidth > 0) while (size > f.minSize && widthAt(size) > f.maxWidth) size = Math.max(f.minSize, size - 0.25);
  const width = widthAt(size);
  const x = f.align === 'center' ? f.x - width / 2 : f.align === 'right' ? f.x - width : f.x;
  return { size, width, x };
}

export function fontsUsed(cfg: TemplateConfig): FontId[] {
  return [...new Set(cfg.fields.filter((f): f is TextField => f.kind === 'text' && f.visible).map((f) => f.font))];
}

export function newFieldId() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function hexToRgb01(hex: string): [number, number, number] {
  const h = HEX_RE.test(hex) ? hex.slice(1) : '000000';
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

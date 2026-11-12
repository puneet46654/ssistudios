'use client';

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { ClipboardPaste, Copy, Download, Link2, QrCode, X } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/misc';
import { downloadBlob } from '@/lib/utils';

type Level = 'L' | 'M' | 'Q' | 'H';
const LEVELS: { id: Level; label: string }[] = [
  { id: 'L', label: 'Low (7%), smallest code' },
  { id: 'M', label: 'Medium (15%), recommended' },
  { id: 'Q', label: 'High (25%)' },
  { id: 'H', label: 'Highest (30%), best for print' },
];
const SIZES = [256, 512, 1024, 2048];
const MAX_CHARS = 2000;

/** Adds https:// to bare domains like "ssinnovations.com" so phones open them as links. */
function normalise(raw: string) {
  const t = raw.trim();
  if (!t) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t; // already has a scheme (https:, mailto:, tel:, ...)
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t)) return `https://${t}`;
  return t; // plain text is fine in a QR code too
}

/** Short, safe filename from the link, e.g. "qr-ssinnovations-com". */
function fileBase(content: string) {
  const host = (() => {
    try {
      return new URL(content).hostname.replace(/^www\./, '');
    } catch {
      return content.slice(0, 30);
    }
  })();
  const slug = host.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `qr-${slug || 'code'}`;
}

export default function QrCodeGenerator() {
  const [text, setText] = useState('');
  const [size, setSize] = useState(1024);
  const [level, setLevel] = useState<Level>('M');
  const [fg, setFg] = useState('#000000');
  const [bg, setBg] = useState('#ffffff');

  const content = useMemo(() => normalise(text), [text]);
  // While a hex value is half-typed, keep rendering with the last complete colour default.
  const hex = (v: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
  const dark = hex(fg, '#000000');
  const light = hex(bg, '#ffffff');
  const opts = useMemo(() => ({ errorCorrectionLevel: level, margin: 2, color: { dark, light } }), [level, dark, light]);

  // Live preview as SVG (sharp at any zoom). The result is tagged with the input it was made
  // from, so an empty box or a stale render never shows the wrong code.
  const renderKey = content ? JSON.stringify([content, opts]) : '';
  const [render, setRender] = useState({ key: '', svg: '', error: '' });
  useEffect(() => {
    if (!renderKey) return;
    let alive = true;
    QRCode.toString(content, { ...opts, type: 'svg' })
      .then((s) => alive && setRender({ key: renderKey, svg: s, error: '' }))
      .catch(() => alive && setRender({ key: renderKey, svg: '', error: 'This is too long for a QR code. Use a shorter link.' }));
    return () => {
      alive = false;
    };
  }, [renderKey, content, opts]);
  const current = renderKey && render.key === renderKey;
  const svg = current ? render.svg : '';
  const error = current ? render.error : '';

  const pngBlob = async () => {
    const url = await QRCode.toDataURL(content, { ...opts, width: size });
    return (await fetch(url)).blob();
  };

  const downloadPng = async () => {
    try {
      downloadBlob(await pngBlob(), `${fileBase(content)}.png`);
    } catch {
      toast.error('Could not create the PNG.');
    }
  };

  const downloadSvg = () => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${fileBase(content)}.svg`);

  const copyImage = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
      toast.success('QR code copied. Paste it anywhere.');
    } catch {
      toast.error('Your browser blocked copying images. Use Download instead.');
    }
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setText(t.trim().slice(0, MAX_CHARS));
      else toast('Clipboard is empty.');
    } catch {
      toast.error('Paste blocked by the browser. Press Ctrl+V in the box instead.');
    }
  };

  const lowContrast = dark.toLowerCase() === light.toLowerCase();

  return (
    <div className="ssi-rise space-y-4 sm:space-y-5 lg:space-y-6">
      <PageHeader title="QR Code Generator" description="Paste any link and get a QR code instantly. Download it as PNG or SVG for print, slides or certificates." />

      <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
        <Card className="lg:col-span-3">
          <CardHeader title="Link or text" description="Website, video, form, Google Drive file, or any text." />
          <CardBody className="space-y-4">
            <Field
              label="Paste your link"
              htmlFor="qr-text"
              hint={content && content !== text.trim() ? `Will open: ${content}` : `${text.length} / ${MAX_CHARS} characters`}
              error={error}
            >
              <div className="relative">
                <Textarea
                  id="qr-text"
                  autoFocus
                  value={text}
                  maxLength={MAX_CHARS}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="https://example.com"
                  className="min-h-28 pr-10 font-mono text-[13px]"
                  aria-invalid={!!error}
                />
                {text && (
                  <button
                    type="button"
                    onClick={() => setText('')}
                    className="absolute right-2 top-2 rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg"
                    aria-label="Clear"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </Field>
            <Button variant="tool" onClick={paste}>
              <ClipboardPaste /> Paste from clipboard
            </Button>

            <div className="grid gap-4 border-t border-border-soft pt-4 sm:grid-cols-2">
              <Field label="Download size" htmlFor="qr-size" hint="1024 px is good for print.">
                <Select id="qr-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s} × {s} px
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Damage tolerance" htmlFor="qr-level" hint="Higher still scans if the code is scratched.">
                <Select id="qr-level" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <ColorField label="Code colour" value={fg} onChange={setFg} />
              <ColorField label="Background" value={bg} onChange={setBg} />
            </div>
            {lowContrast && <p className="text-xs text-danger">Code and background are the same colour, so it won&apos;t scan.</p>}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Preview" description={content ? 'Scan it with your phone camera to test.' : undefined} />
          <CardBody className="space-y-4">
            <div className="mx-auto grid aspect-square w-full max-w-[320px] place-items-center overflow-hidden rounded-2xl border border-border-soft bg-surface-2">
              {svg ? (
                // SVG markup is produced locally by the qrcode library, not from user HTML.
                <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
              ) : (
                <div className="flex flex-col items-center gap-2 p-6 text-center text-subtle">
                  <QrCode className="size-12" strokeWidth={1.4} />
                  <p className="text-sm">Your QR code appears here</p>
                </div>
              )}
            </div>
            {content && svg && (
              <p className="flex items-center gap-1.5 truncate text-xs text-muted" title={content}>
                <Link2 className="size-3.5 shrink-0" /> <span className="truncate">{content}</span>
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button className="sm:col-span-2" onClick={downloadPng} disabled={!svg}>
                <Download /> Download PNG
              </Button>
              <Button variant="secondary" onClick={downloadSvg} disabled={!svg}>
                <Download /> SVG
              </Button>
              <Button variant="secondary" onClick={copyImage} disabled={!svg}>
                <Copy /> Copy image
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = `qr-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1"
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => /^#[0-9a-f]{0,6}$/i.test(e.target.value) && onChange(e.target.value)}
          onBlur={(e) => !/^#[0-9a-f]{6}$/i.test(e.target.value) && onChange(label === 'Background' ? '#ffffff' : '#000000')}
          className="font-mono uppercase"
        />
      </div>
    </Field>
  );
}

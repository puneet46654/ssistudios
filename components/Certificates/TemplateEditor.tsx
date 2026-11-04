'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Dialog as HDialog, DialogPanel, DialogTitle } from '@headlessui/react';
import toast from 'react-hot-toast';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eye,
  EyeOff,
  FileDown,
  Move,
  Plus,
  RotateCcw,
  Square,
  Star,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { cn, downloadBlob } from '@/lib/utils';
import CertificateCanvas from './CertificateCanvas';
import { loadPreviewFont, prefetchBackgrounds, templateBackground } from './livePreview';
import { generateCertificate } from './pdf';
import { resetTemplate, saveTemplateSettings } from './api';
import { useTemplates } from './TemplatesContext';
import {
  DATE_FORMATS,
  FONT_IDS,
  FONTS,
  PAGE,
  SOURCES,
  TEMPLATE_IDS,
  newFieldId,
  type CertificateRecord,
  type RectField,
  type TemplateField,
  type TemplateId,
  type TextField,
} from './templates';
import { doiToInput, inputToDoi, todayDoi, type Certificate } from './types';

interface Draft {
  fields: TemplateField[];
  filenamePattern: string;
}

const ZOOMS = [1, 1.5, 2, 3] as const;

export default function TemplateEditor({
  open,
  onClose,
  initialTemplate,
  records,
}: {
  open: boolean;
  onClose: () => void;
  initialTemplate?: TemplateId;
  /** Real records available for previewing (current table page). */
  records: Certificate[];
}) {
  const { settings, setSettings } = useTemplates();
  const [tpl, setTpl] = useState<TemplateId>(initialTemplate ?? settings.defaultTemplate);
  const [drafts, setDrafts] = useState<Record<TemplateId, Draft>>(() => draftsFrom(settings));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sample, setSample] = useState<CertificateRecord>(() => sampleFrom(records[0]));
  const [sampleRecordId, setSampleRecordId] = useState<string>(records[0]?._id ?? '');
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [bg, setBg] = useState<{ file: string; url: string | null; error: string | null }>({ file: '', url: null, error: null });
  const [fontsVersion, setFontsVersion] = useState(0);
  const [saving, setSaving] = useState<'save' | 'reset' | 'default' | 'test' | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'discard' | null>(null);

  // Re-sync drafts when (re)opened.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setDrafts(draftsFrom(settings));
      setTpl(initialTemplate ?? settings.defaultTemplate);
      setSelectedId(null);
      setZoom(1);
      if (records[0] && !sampleRecordId) {
        setSample(sampleFrom(records[0]));
        setSampleRecordId(records[0]._id);
      }
    }
    wasOpen.current = open;
  }, [open, settings, initialTemplate, records, sampleRecordId]);

  const saved = settings.templates[tpl];
  const draft = drafts[tpl];
  const dirtyIds = TEMPLATE_IDS.filter((id) => !sameDraft(drafts[id], settings.templates[id]));
  const dirty = dirtyIds.includes(tpl);
  const selected = draft.fields.find((f) => f.id === selectedId) ?? null;

  // Template background: rendered once per template (cached), never on edits.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const file = saved.file;
    templateBackground(file)
      .then((url) => alive && setBg({ file, url, error: null }))
      .catch((e) => alive && setBg({ file, url: null, error: e instanceof Error ? e.message : 'render failed' }));
    prefetchBackgrounds(TEMPLATE_IDS.map((id) => settings.templates[id].file).filter((f) => f !== file));
    return () => {
      alive = false;
    };
  }, [open, saved.file, settings.templates]);
  const bgUrl = bg.file === saved.file ? bg.url : null;
  const bgError = bg.file === saved.file ? bg.error : null;

  // Load the exact TTFs used by visible text fields; re-measure when they arrive.
  const fontKey = useMemo(
    () => [...new Set(draft.fields.filter((f): f is TextField => f.kind === 'text').map((f) => f.font))].sort().join(','),
    [draft.fields],
  );
  useEffect(() => {
    if (!open || !fontKey) return;
    let alive = true;
    Promise.all(fontKey.split(',').map((id) => loadPreviewFont(id as TextField['font']).catch(() => {}))).then(
      () => alive && setFontsVersion((v) => v + 1),
    );
    return () => {
      alive = false;
    };
  }, [open, fontKey]);

  const previewRecord: CertificateRecord = useMemo(
    () => ({
      name: sample.name.trim() || 'Recipient Name',
      hospital: sample.hospital?.trim() || 'Hospital Name',
      certificateNo: sample.certificateNo?.trim() || 'CERT-0000',
      doi: sample.doi || todayDoi(),
    }),
    [sample],
  );

  // ---------- draft mutations ----------
  const setFields = (fn: (fields: TemplateField[]) => TemplateField[]) =>
    setDrafts((d) => ({ ...d, [tpl]: { ...d[tpl], fields: fn(d[tpl].fields) } }));
  const patch = (id: string, p: Partial<TextField> | Partial<RectField>) =>
    setFields((fs) => fs.map((f) => (f.id === id ? ({ ...f, ...p } as TemplateField) : f)));
  const remove = (id: string) => {
    setFields((fs) => fs.filter((f) => f.id !== id));
    setSelectedId(null);
  };
  const addText = () => {
    const f: TextField = {
      id: newFieldId(),
      kind: 'text',
      label: 'Custom text',
      source: 'static',
      text: 'New text',
      prefix: '',
      suffix: '',
      x: PAGE.width / 2,
      y: PAGE.height / 2,
      align: 'center',
      font: 'sora-regular',
      size: 12,
      minSize: 12,
      maxWidth: 0,
      color: '#000000',
      transform: 'none',
      dateFormat: 'DD/MM/YYYY',
      visible: true,
    };
    setFields((fs) => [...fs, f]);
    setSelectedId(f.id);
  };
  const addRect = () => {
    const f: RectField = { id: newFieldId(), kind: 'rect', label: 'Cover box', x: PAGE.width / 2 - 60, y: PAGE.height / 2 - 7, w: 120, h: 14, color: '#ffffff', visible: true };
    setFields((fs) => [f, ...fs]);
    setSelectedId(f.id);
  };

  // ---------- persistence ----------
  const save = async () => {
    setSaving('save');
    try {
      const s = await saveTemplateSettings({ template: tpl, fields: draft.fields, filenamePattern: draft.filenamePattern });
      setSettings(s);
      setDrafts((d) => ({ ...d, [tpl]: toDraft(s.templates[tpl]) }));
      toast.success(`${saved.label} layout saved for the whole team.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(null);
    }
  };
  const reset = async () => {
    setSaving('reset');
    try {
      const s = await resetTemplate(tpl);
      setSettings(s);
      setDrafts((d) => ({ ...d, [tpl]: toDraft(s.templates[tpl]) }));
      setSelectedId(null);
      toast.success(`${saved.label} restored to the built-in layout.`);
      setConfirm(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not reset.');
    } finally {
      setSaving(null);
    }
  };
  const makeDefault = async () => {
    setSaving('default');
    try {
      const s = await saveTemplateSettings({ defaultTemplate: tpl });
      setSettings(s);
      toast.success(`${saved.label} is now the default template.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the default.');
    } finally {
      setSaving(null);
    }
  };
  const testPdf = async () => {
    setSaving('test');
    try {
      const { blob, filename } = await generateCertificate({ ...saved, fields: draft.fields, filenamePattern: draft.filenamePattern }, previewRecord);
      downloadBlob(blob, filename);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate the PDF.');
    } finally {
      setSaving(null);
    }
  };
  const requestClose = () => (dirtyIds.length ? setConfirm('discard') : onClose());

  const pickRecord = (id: string) => {
    setSampleRecordId(id);
    const r = records.find((x) => x._id === id);
    if (r) setSample(sampleFrom(r));
  };
  const editSample = (p: Partial<CertificateRecord>) => {
    setSampleRecordId('');
    setSample((s) => ({ ...s, ...p }));
  };

  return (
    <>
      <HDialog open={open} onClose={requestClose} className="relative z-50">
        <DialogPanel className="fixed inset-0 flex flex-col bg-bg">
          {/* Top bar */}
          <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2.5 sm:px-5">
            <Button variant="ghost" size="icon-sm" onClick={requestClose} aria-label="Close editor">
              <X />
            </Button>
            <DialogTitle className="mr-1 text-[15px] font-semibold text-fg">Template editor</DialogTitle>

            <div role="tablist" aria-label="Template" className="flex max-w-full overflow-x-auto rounded-xl border border-border bg-surface-2 p-0.5">
              {TEMPLATE_IDS.map((id) => {
                const active = id === tpl;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => {
                      setTpl(id);
                      setSelectedId(null);
                    }}
                    className={cn(
                      'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
                      active ? 'bg-surface text-accent shadow-card' : 'text-muted hover:text-fg',
                    )}
                  >
                    {settings.defaultTemplate === id && <Star className="size-3 fill-current" aria-label="Default" />}
                    {settings.templates[id].label}
                    {dirtyIds.includes(id) && <span className="size-1.5 rounded-full bg-warning" aria-label="unsaved changes" />}
                  </button>
                );
              })}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-xs text-muted md:inline">{dirty ? 'Unsaved changes' : saved.customized ? 'Saved' : 'Built-in layout'}</span>
              <Button variant="tool" size="sm" onClick={testPdf} loading={saving === 'test'} title="Download a real PDF with the current layout">
                <FileDown /> <span className="hidden sm:inline">Test PDF</span>
              </Button>
              <Button size="sm" onClick={save} loading={saving === 'save'} disabled={!dirty || !!saving}>
                Save
              </Button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Canvas area */}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-soft bg-surface/70 px-3 py-2 sm:px-5">
                <span className="text-xs font-medium text-muted">Preview as</span>
                <Select
                  aria-label="Preview with a record"
                  value={sampleRecordId}
                  onChange={(e) => pickRecord(e.target.value)}
                  className="h-8 w-56 max-w-full text-xs"
                >
                  <option value="">Custom values</option>
                  {records.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} · {r.certificateNo}
                    </option>
                  ))}
                </Select>
                <div className="ml-auto flex items-center gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])} disabled={zoom === ZOOMS[0]} aria-label="Zoom out">
                    <ZoomOut />
                  </Button>
                  <button type="button" onClick={() => setZoom(1)} className="w-12 text-center text-xs font-medium tabular-nums text-muted hover:text-fg" title="Fit to screen">
                    {zoom === 1 ? 'Fit' : `${zoom * 100}%`}
                  </button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="Zoom in">
                    <ZoomIn />
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto bg-surface-3/60 p-4 sm:p-8">
                <div className="mx-auto" style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? 1100 : undefined }}>
                  <CertificateCanvas
                    background={bgUrl}
                    bgError={bgError}
                    fields={draft.fields}
                    record={previewRecord}
                    selectedId={selectedId}
                    fontsVersion={fontsVersion}
                    onSelect={setSelectedId}
                    onMove={(id, x, y) => patch(id, { x, y })}
                  />
                </div>
              </div>

              <p className="flex shrink-0 items-center gap-1.5 border-t border-border-soft bg-surface px-3 py-2 text-xs text-muted sm:px-5">
                <Move className="size-3.5 shrink-0" />
                Click a field to select it, drag to move. Arrow keys nudge 1 pt (Shift = 10 pt, Alt = 0.5 pt). Centred text snaps to the middle.
              </p>
            </main>

            {/* Inspector */}
            <aside className="flex max-h-[48dvh] min-h-0 w-full shrink-0 flex-col overflow-y-auto border-t border-border bg-surface lg:max-h-none lg:w-[380px] lg:border-l lg:border-t-0">
              {selected ? (
                <Inspector
                  key={selected.id}
                  field={selected}
                  onChange={(p) => patch(selected.id, p)}
                  onRemove={() => remove(selected.id)}
                  onBack={() => setSelectedId(null)}
                />
              ) : (
                <div className="space-y-5 p-4 sm:p-5">
                  <Section
                    title="Fields"
                    actions={
                      <div className="flex gap-1">
                        <Button variant="tool" size="sm" onClick={addText}>
                          <Plus /> Text
                        </Button>
                        <Button variant="tool" size="sm" onClick={addRect} title="A solid box to cover text printed on the template">
                          <Square /> Cover box
                        </Button>
                      </div>
                    }
                  >
                    <ul className="divide-y divide-border-soft overflow-hidden rounded-xl border border-border">
                      {draft.fields.length === 0 && <li className="px-3 py-4 text-center text-xs text-muted">No fields yet.</li>}
                      {draft.fields.map((f) => (
                        <li key={f.id} className="flex items-center gap-1 pr-1 hover:bg-surface-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(f.id)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                          >
                            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent/[0.06] text-accent">
                              {f.kind === 'rect' ? <Square className="size-3.5" /> : <Type className="size-3.5" />}
                            </span>
                            <span className="min-w-0">
                              <span className={cn('block truncate text-[13px] font-medium', f.visible ? 'text-fg' : 'text-subtle line-through')}>{f.label}</span>
                              <span className="block truncate text-[11px] text-subtle">
                                {f.kind === 'rect' ? `${f.w} × ${f.h} pt box` : `${FONTS[f.font].label} · ${f.size} pt`}
                              </span>
                            </span>
                          </button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => patch(f.id, { visible: !f.visible })}
                            aria-label={f.visible ? `Hide ${f.label}` : `Show ${f.label}`}
                            title={f.visible ? 'Hide' : 'Show'}
                          >
                            {f.visible ? <Eye /> : <EyeOff />}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </Section>

                  <Section title="Preview values" hint="Only for previewing; nothing here is saved.">
                    <div className="grid gap-2">
                      <Input aria-label="Preview name" placeholder="Recipient name" value={sample.name} onChange={(e) => editSample({ name: e.target.value })} className="h-9" />
                      <Input aria-label="Preview hospital" placeholder="Hospital" value={sample.hospital ?? ''} onChange={(e) => editSample({ hospital: e.target.value })} className="h-9" />
                      <div className="grid grid-cols-2 gap-2">
                        <Input aria-label="Preview certificate number" placeholder="Certificate No." value={sample.certificateNo ?? ''} onChange={(e) => editSample({ certificateNo: e.target.value })} className="h-9" />
                        <Input aria-label="Preview date of issue" type="date" value={doiToInput(sample.doi ?? '')} onChange={(e) => editSample({ doi: inputToDoi(e.target.value) })} className="h-9" />
                      </div>
                    </div>
                  </Section>

                  <Section title="Template">
                    <Field label="Download file name" hint="Tokens: {name} {hospital} {certificateNo} {doi}">
                      <Input
                        value={draft.filenamePattern}
                        onChange={(e) => setDrafts((d) => ({ ...d, [tpl]: { ...d[tpl], filenamePattern: e.target.value } }))}
                        className="h-9"
                      />
                    </Field>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {settings.defaultTemplate === tpl ? (
                        <Badge tone="accent">
                          <Star className="size-3 fill-current" /> Default template
                        </Badge>
                      ) : (
                        <Button variant="tool" size="sm" onClick={makeDefault} loading={saving === 'default'} disabled={!!saving}>
                          <Star /> Set as default
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setDrafts((d) => ({ ...d, [tpl]: toDraft(saved) }))} disabled={!dirty}>
                        <RotateCcw /> Discard changes
                      </Button>
                      <Button variant="danger-ghost" size="sm" onClick={() => setConfirm('reset')} disabled={!saved.customized || !!saving}>
                        Reset to built-in
                      </Button>
                    </div>
                  </Section>
                </div>
              )}
            </aside>
          </div>
        </DialogPanel>
      </HDialog>

      <ConfirmDialog
        open={confirm === 'reset'}
        onClose={() => setConfirm(null)}
        onConfirm={reset}
        loading={saving === 'reset'}
        danger
        title={`Reset ${saved.label} to the built-in layout?`}
        description="The saved layout for this template is removed for everyone, and the original positions, fonts and sizes come back."
        confirmLabel="Reset template"
      />
      <ConfirmDialog
        open={confirm === 'discard'}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          setDrafts(draftsFrom(settings));
          onClose();
        }}
        danger
        title="Discard unsaved changes?"
        description={`You have unsaved changes to ${dirtyIds.map((id) => settings.templates[id].label).join(', ')}.`}
        confirmLabel="Discard"
      />
    </>
  );
}

// ---------- Inspector (selected field) ----------

function Inspector({
  field: f,
  onChange,
  onRemove,
  onBack,
}: {
  field: TemplateField;
  onChange: (p: Partial<TextField> | Partial<RectField>) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border-soft bg-surface px-4 py-3 sm:px-5">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          ← Fields
        </Button>
        <span className="ml-auto" />
        <Button variant="ghost" size="icon-sm" onClick={() => onChange({ visible: !f.visible })} aria-label={f.visible ? 'Hide field' : 'Show field'} title={f.visible ? 'Hide' : 'Show'}>
          {f.visible ? <Eye /> : <EyeOff />}
        </Button>
        <Button variant="danger-ghost" size="icon-sm" onClick={onRemove} aria-label="Remove field" title="Remove field">
          <Trash2 />
        </Button>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <Field label="Field name">
          <Input value={f.label} onChange={(e) => onChange({ label: e.target.value })} className="h-9 font-medium" />
        </Field>

        {f.kind === 'text' ? (
          <>
            <Section title="Content">
              <div className="space-y-2.5">
                <Field label="Prints">
                  <Select value={f.source} onChange={(e) => onChange({ source: e.target.value as TextField['source'] })} className="h-9">
                    {SOURCES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {f.source === 'static' ? (
                  <Field label="Text">
                    <Textarea value={f.text} onChange={(e) => onChange({ text: e.target.value })} className="min-h-16" />
                  </Field>
                ) : (
                  <>
                    <Field label="Default text" hint="Printed when the record has no value. Leave empty to print nothing.">
                      <Input value={f.text} onChange={(e) => onChange({ text: e.target.value })} className="h-9" />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Text before">
                        <Input value={f.prefix} onChange={(e) => onChange({ prefix: e.target.value })} className="h-9" placeholder="e.g. Dr. " />
                      </Field>
                      <Field label="Text after">
                        <Input value={f.suffix} onChange={(e) => onChange({ suffix: e.target.value })} className="h-9" />
                      </Field>
                    </div>
                  </>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Letter case">
                    <Select value={f.transform} onChange={(e) => onChange({ transform: e.target.value as TextField['transform'] })} className="h-9">
                      <option value="none">As written</option>
                      <option value="uppercase">UPPERCASE</option>
                      <option value="titlecase">Title Case</option>
                    </Select>
                  </Field>
                  {f.source === 'doi' && (
                    <Field label="Date format">
                      <Select value={f.dateFormat} onChange={(e) => onChange({ dateFormat: e.target.value as TextField['dateFormat'] })} className="h-9">
                        {DATE_FORMATS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
              </div>
            </Section>

            <Section title="Style">
              <div className="space-y-3">
                <Field label="Font">
                  <Select value={f.font} onChange={(e) => onChange({ font: e.target.value as TextField['font'] })} className="h-9">
                    {FONT_IDS.map((id) => (
                      <option key={id} value={id}>
                        {FONTS[id].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <Label>Text size</Label>
                    <span className="text-xs tabular-nums text-muted">{f.size} pt</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={72}
                    step={0.5}
                    value={f.size}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      onChange({ size: v, minSize: Math.min(f.minSize, v) });
                    }}
                    className="w-full accent-[#283F8F]"
                    aria-label="Text size"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Num label="Size (pt)" value={f.size} min={2} step={0.5} onChange={(v) => onChange({ size: v, minSize: Math.min(f.minSize, v) })} />
                  <ColorInput label="Colour" value={f.color} onChange={(v) => onChange({ color: v })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Alignment</Label>
                  <div className="inline-flex h-9 rounded-xl border border-border p-0.5" role="radiogroup" aria-label="Alignment">
                    {(
                      [
                        ['left', AlignLeft, 'Left'],
                        ['center', AlignCenter, 'Centre'],
                        ['right', AlignRight, 'Right'],
                      ] as const
                    ).map(([a, Icon, label]) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={f.align === a}
                        onClick={() => onChange({ align: a })}
                        className={cn(
                          'flex flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                          f.align === a ? 'bg-accent/[0.07] text-accent' : 'text-muted hover:bg-surface-2',
                        )}
                      >
                        <Icon className="size-4" /> {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Section>

            <Section title="Fit long text" hint="Long names shrink down to the minimum size to stay within the width (0 = no limit). The dotted box on the canvas shows the area.">
              <div className="grid grid-cols-2 gap-2">
                <Num label="Max width (pt)" value={f.maxWidth} min={0} onChange={(v) => onChange({ maxWidth: v })} />
                <Num label="Min size (pt)" value={f.minSize} min={2} step={0.5} onChange={(v) => onChange({ minSize: Math.min(v, f.size) })} />
              </div>
            </Section>
          </>
        ) : (
          <Section title="Box">
            <div className="grid grid-cols-2 gap-2">
              <Num label="Width (pt)" value={f.w} onChange={(v) => onChange({ w: v })} min={0} />
              <Num label="Height (pt)" value={f.h} onChange={(v) => onChange({ h: v })} min={0} />
              <ColorInput label="Fill" value={f.color} onChange={(v) => onChange({ color: v })} />
            </div>
          </Section>
        )}

        <Section title="Position" hint={f.kind === 'text' ? (f.align === 'center' ? 'X is the centre of the text, Y its baseline.' : f.align === 'right' ? 'X is where the text ends, Y its baseline.' : 'X is where the text starts, Y its baseline.') : 'Bottom-left corner of the box.'}>
          <div className="grid grid-cols-2 gap-2">
            <Num label="X (pt)" value={f.x} onChange={(v) => onChange({ x: v })} />
            <Num label="Y (pt)" value={f.y} onChange={(v) => onChange({ y: v })} />
          </div>
          {f.kind === 'text' && (
            <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => onChange({ x: Math.round((PAGE.width / 2) * 100) / 100, align: 'center' })}>
              <AlignCenter /> Centre on page
            </Button>
          )}
        </Section>
      </div>
    </div>
  );
}

// ---------- small building blocks ----------

function Section({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-subtle">{title}</h3>
        {actions}
      </div>
      {children}
      {hint && <p className="mt-2 text-[11px] leading-snug text-subtle">{hint}</p>}
    </section>
  );
}

function Num({ label, value, onChange, min, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; step?: number }) {
  const [text, setText] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    if (parseFloat(text) !== value) setText(String(value));
  }
  return (
    <Field label={label}>
      <Input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(round(min !== undefined ? Math.max(min, n) : n));
        }}
        onBlur={() => setText(String(value))}
        className="h-9 tabular-nums"
      />
    </Field>
  );
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <Field label={label}>
      <div className="flex h-9 items-center gap-2 rounded-xl border border-border bg-surface pl-1 pr-2 focus-within:border-accent/50 focus-within:ring-4 focus-within:ring-ring">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} picker`}
          className="size-7 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
        />
        <input
          value={text}
          aria-label={`${label} hex value`}
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase());
          }}
          onBlur={() => setText(value)}
          className="w-full min-w-0 bg-transparent text-sm uppercase tabular-nums text-fg focus:outline-none"
        />
      </div>
    </Field>
  );
}

// ---------- helpers ----------

const round = (n: number) => Math.round(n * 100) / 100;

function toDraft(t: { fields: TemplateField[]; filenamePattern: string }): Draft {
  return { fields: structuredClone(t.fields), filenamePattern: t.filenamePattern };
}

function draftsFrom(s: { templates: Record<TemplateId, { fields: TemplateField[]; filenamePattern: string }> }) {
  return Object.fromEntries(TEMPLATE_IDS.map((id) => [id, toDraft(s.templates[id])])) as Record<TemplateId, Draft>;
}

function sameDraft(d: Draft, t: { fields: TemplateField[]; filenamePattern: string }) {
  return d.filenamePattern === t.filenamePattern && JSON.stringify(d.fields) === JSON.stringify(t.fields);
}

function sampleFrom(r?: Certificate): CertificateRecord {
  if (r) return { name: r.name, hospital: r.hospital, doi: r.doi, certificateNo: r.certificateNo };
  return { name: '', hospital: '', doi: todayDoi(), certificateNo: '' };
}

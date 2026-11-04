'use client';

import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { TemplatePicker } from './GenerateDialog';
import { useTemplates } from './TemplatesContext';
import type { TemplateId } from './templates';
import { doiToInput, inputToDoi, todayDoi } from './types';

/** Generate a one-off certificate without saving a database record. */
export default function QuickCertificateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, config, download } = useTemplates();
  const [tpl, setTpl] = useState<TemplateId>(settings.defaultTemplate);
  const [name, setName] = useState('');
  const [hospital, setHospital] = useState('');
  const [certificateNo, setCertificateNo] = useState('');
  const [doi, setDoi] = useState(todayDoi());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Reset the form each time the dialog opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setName('');
      setHospital('');
      setCertificateNo('');
      setDoi(todayDoi());
      setError('');
    }
  }

  // Which record fields does the chosen layout actually print?
  const uses = new Set(config(tpl).fields.flatMap((f) => (f.kind === 'text' && f.visible ? [f.source] : [])));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter the recipient name.');
    setBusy(true);
    await download({ name: name.trim(), hospital: hospital.trim(), certificateNo: certificateNo.trim(), doi }, tpl);
    setBusy(false);
  };

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      size="lg"
      title="Quick certificate"
      description="Generate a single PDF without adding it to the database."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button type="submit" form="quick-cert-form" loading={busy}>
            {!busy && <Download />} Download {settings.templates[tpl].label}
          </Button>
        </>
      }
    >
      <form id="quick-cert-form" onSubmit={submit} className="space-y-4" noValidate>
        <TemplatePicker value={tpl} onChange={setTpl} disabled={busy} />
        <Field label="Recipient name" htmlFor="qc-name" error={error}>
          <Input id="qc-name" value={name} onChange={(e) => (setName(e.target.value), setError(''))} aria-invalid={!!error} autoFocus />
        </Field>
        {(uses.has('hospital') || uses.has('certificateNo') || uses.has('doi')) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {uses.has('hospital') && (
              <Field label="Hospital" htmlFor="qc-hospital" className="sm:col-span-2">
                <Input id="qc-hospital" value={hospital} onChange={(e) => setHospital(e.target.value)} />
              </Field>
            )}
            {uses.has('certificateNo') && (
              <Field label="Certificate No." htmlFor="qc-no">
                <Input id="qc-no" value={certificateNo} onChange={(e) => setCertificateNo(e.target.value)} />
              </Field>
            )}
            {uses.has('doi') && (
              <Field label="Date of issue" htmlFor="qc-doi">
                <Input id="qc-doi" type="date" value={doiToInput(doi)} onChange={(e) => setDoi(inputToDoi(e.target.value))} />
              </Field>
            )}
          </div>
        )}
      </form>
    </Dialog>
  );
}

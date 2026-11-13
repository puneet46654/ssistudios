'use client';

import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Download } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { createCertificate, PossibleDuplicateError, updateCertificate } from './api';
import { useTemplates } from './TemplatesContext';
import { doiToInput, inputToDoi, isValidDoi, normalizeDoi, todayDoi, type Certificate, type CertificateInput } from './types';

type Errors = Partial<Record<keyof CertificateInput, string>>;

/** Add (cert = null) or edit an existing certificate. */
export default function CertificateFormDialog({
  open,
  cert,
  hospitals,
  onClose,
  onSaved,
}: {
  open: boolean;
  cert: Certificate | null;
  hospitals: string[];
  onClose: () => void;
  onSaved: (c: Certificate, created: boolean) => void;
}) {
  const { settings, download } = useTemplates();
  const [form, setForm] = useState<CertificateInput>({ certificateNo: '', name: '', hospital: '', doi: todayDoi() });
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<'save' | 'download' | null>(null);
  // Existing records with the same name + hospital, shown before saving a likely duplicate.
  const [dup, setDup] = useState<{ matches: Certificate[]; mode: 'save' | 'download' } | null>(null);
  const editing = !!cert;

  useEffect(() => {
    if (!open) return;
    setForm(cert ? { certificateNo: cert.certificateNo, name: cert.name, hospital: cert.hospital, doi: normalizeDoi(cert.doi) } : { certificateNo: '', name: '', hospital: '', doi: todayDoi() });
    setErrors({});
    setDup(null);
  }, [open, cert]);

  const set = (k: keyof CertificateInput, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    if (k === 'name' || k === 'hospital') setDup(null);
  };

  const submit = async (e: FormEvent | null, mode: 'save' | 'download' = 'save', allowDuplicate = false) => {
    e?.preventDefault();
    const clean: CertificateInput = {
      certificateNo: form.certificateNo.trim(),
      name: form.name.trim().replace(/\s+/g, ' '),
      hospital: form.hospital.trim().replace(/\s+/g, ' '),
      doi: form.doi,
    };
    const errs: Errors = {};
    if (!clean.certificateNo) errs.certificateNo = 'Required';
    if (!clean.name) errs.name = 'Required';
    if (!clean.hospital) errs.hospital = 'Required';
    if (!isValidDoi(clean.doi)) errs.doi = 'Pick a valid date';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(mode);
    try {
      const saved = editing
        ? await updateCertificate(cert!._id, clean, { allowDuplicate })
        : await createCertificate(clean, { allowDuplicate });
      setDup(null);
      toast.success(editing ? 'Certificate updated.' : 'Certificate added.');
      onSaved(saved, !editing);
      if (mode === 'download') await download(saved);
      onClose();
    } catch (err) {
      if (err instanceof PossibleDuplicateError) {
        setDup({ matches: err.matches, mode });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Could not save.';
      if (/already exists/i.test(msg)) setErrors({ certificateNo: msg });
      else toast.error(msg);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'Edit certificate' : 'Add certificate'}
      description={editing ? `Certificate ${cert!.certificateNo}` : 'The record is saved to the database and can be downloaded at any time.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={!!saving}>
            Cancel
          </Button>
          <Button variant="tool" onClick={(e) => submit(e, 'download')} loading={saving === 'download'} disabled={!!saving}>
            {saving !== 'download' && <Download />} Save &amp; download {settings.templates[settings.defaultTemplate].label}
          </Button>
          <Button type="submit" form="certificate-form" loading={saving === 'save'} disabled={!!saving}>
            {editing ? 'Save changes' : 'Add certificate'}
          </Button>
        </>
      }
    >
      {dup && (
        <div role="alert" className="mb-4 rounded-xl border border-warning/30 bg-warning-soft p-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-fg">Possible duplicate</p>
              <p className="mt-0.5 text-xs text-fg-2">
                {dup.matches.length === 1 ? 'This person already has a certificate' : `This person already has ${dup.matches.length} certificates`} at this hospital:
              </p>
              <ul className="mt-2 space-y-1">
                {dup.matches.slice(0, 5).map((m) => (
                  <li key={m._id} className="flex flex-wrap items-baseline gap-x-2 text-xs text-fg-2">
                    <span className="font-mono text-fg">{m.certificateNo}</span>
                    <span className="truncate">{m.name}</span>
                    <span className="text-subtle">issued {m.doi}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setDup(null)} disabled={!!saving}>
                  Go back
                </Button>
                <Button size="sm" onClick={() => submit(null, dup.mode, true)} loading={!!saving} disabled={!!saving}>
                  Save anyway
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      <form id="certificate-form" onSubmit={(e) => submit(e)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Certificate No." htmlFor="cf-no" error={errors.certificateNo} className="sm:col-span-1">
          <Input id="cf-no" value={form.certificateNo} onChange={(e) => set('certificateNo', e.target.value)} aria-invalid={!!errors.certificateNo} autoFocus autoComplete="off" />
        </Field>
        <Field label="Date of issue" htmlFor="cf-doi" error={errors.doi}>
          <Input id="cf-doi" type="date" value={doiToInput(form.doi)} onChange={(e) => set('doi', inputToDoi(e.target.value))} aria-invalid={!!errors.doi} />
        </Field>
        <Field label="Recipient name" htmlFor="cf-name" error={errors.name} hint="Printed exactly as typed, e.g. Dr. Asha Rao" className="sm:col-span-2">
          <Input id="cf-name" value={form.name} onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} autoComplete="off" />
        </Field>
        <Field label="Hospital" htmlFor="cf-hospital" error={errors.hospital} hint={hospitals.length ? 'Pick an existing hospital or type a new one' : undefined} className="sm:col-span-2">
          <Input id="cf-hospital" list="cf-hospital-options" value={form.hospital} onChange={(e) => set('hospital', e.target.value)} aria-invalid={!!errors.hospital} autoComplete="off" />
          <datalist id="cf-hospital-options">
            {hospitals.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        </Field>
      </form>
    </Dialog>
  );
}

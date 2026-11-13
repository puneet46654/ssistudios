'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { fetchTemplateSettings } from './api';
import { downloadBlob } from '@/lib/utils';
import { generateCertificate } from './pdf';
import { builtinSettings, TEMPLATE_IDS, type CertificateRecord, type TemplateConfig, type TemplateId, type TemplateSettings } from './templates';

interface Ctx {
  settings: TemplateSettings;
  /** True until the saved settings have loaded (built-in layouts are used meanwhile). */
  loading: boolean;
  /** Set when saved settings could not be loaded; built-in layouts are in use. */
  error: string | null;
  setSettings: (s: TemplateSettings) => void;
  reload: () => void;
  config: (id: TemplateId) => TemplateConfig;
  templates: TemplateConfig[];
  /** Generate and download one certificate. */
  download: (rec: CertificateRecord, id?: TemplateId) => Promise<void>;
}

const TemplatesContext = createContext<Ctx | null>(null);

export function TemplatesProvider({ children, initialSettings = null }: { children: ReactNode; initialSettings?: TemplateSettings | null }) {
  const [settings, setSettings] = useState<TemplateSettings>(initialSettings ?? builtinSettings);
  const [loading, setLoading] = useState(!initialSettings);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  // Saved layouts usually arrive with the page; fetch only if they didn't, or on reload().
  const skipFirst = useRef(!!initialSettings);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    let alive = true;
    fetchTemplateSettings()
      .then((s) => {
        if (!alive) return;
        setSettings(s);
        setError(null);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setError(e.message);
        toast.error('Could not load saved certificate layouts. Using built-in layouts.');
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [nonce]);

  const config = useCallback((id: TemplateId) => settings.templates[id], [settings]);

  const download = useCallback(
    async (rec: CertificateRecord, id?: TemplateId) => {
      const cfg = settings.templates[id ?? settings.defaultTemplate];
      const t = toast.loading(`Generating ${cfg.label} certificate…`);
      try {
        const { blob, filename } = await generateCertificate(cfg, rec);
        downloadBlob(blob, filename);
        toast.success(`Downloaded ${filename}`, { id: t });
      } catch (e) {
        console.error(e);
        toast.error(`Could not generate the PDF: ${e instanceof Error ? e.message : 'unknown error'}`, { id: t });
      }
    },
    [settings],
  );

  const value = useMemo<Ctx>(
    () => ({
      settings,
      loading,
      error,
      setSettings,
      reload: () => setNonce((n) => n + 1),
      config,
      templates: TEMPLATE_IDS.map((id) => settings.templates[id]),
      download,
    }),
    [settings, loading, error, config, download],
  );

  return <TemplatesContext.Provider value={value}>{children}</TemplatesContext.Provider>;
}

export function useTemplates() {
  const ctx = useContext(TemplatesContext);
  if (!ctx) throw new Error('useTemplates must be used inside <TemplatesProvider>');
  return ctx;
}

'use client';

import { useCallback, useEffect, useState } from 'react';

export type SizeUnit = 'KB' | 'MB';
export interface TargetState {
  enabled: boolean;
  value: number;
  unit: SizeUnit;
}
export const targetBytes = (t: TargetState) => (t.enabled && t.value > 0 ? Math.round(t.value * (t.unit === 'MB' ? 1024 * 1024 : 1024)) : null);

export interface PresetDef<O> {
  id: string;
  title: string;
  /** Expected outcome, e.g. "MP4 720p · under 16 MB". */
  outcome: string;
  /** Values the preset sets; the rest come from defaults. */
  values: Partial<O>;
  /** Selecting the preset turns on this target; `null` turns the target off; omitted leaves it alone. */
  target?: Omit<TargetState, 'enabled'> | null;
  badge?: string;
  disabled?: boolean;
  disabledReason?: string;
}

interface Stored<O> {
  preset: string;
  custom: O;
  target: TargetState;
}

// v2: "quality 100% by default" — older saved values must not override the new first-run defaults.
const KEY = (slug: string) => `ssi.converter.${slug}.v2`;

function load<O>(slug: string, fallback: Stored<O>, presets: PresetDef<O>[]): Stored<O> {
  try {
    const raw = window.localStorage.getItem(KEY(slug));
    if (!raw) return fallback;
    const s = JSON.parse(raw) as Partial<Stored<O>>;
    const preset =
      typeof s.preset === 'string' && (s.preset === 'custom' || presets.some((p) => p.id === s.preset && !p.disabled)) ? s.preset : fallback.preset;
    return {
      preset,
      custom: { ...fallback.custom, ...(s.custom ?? {}) },
      target: { ...fallback.target, ...(s.target ?? {}) },
    };
  } catch {
    return fallback;
  }
}

/**
 * Preset-first settings with a "Custom" escape hatch, remembered per task in localStorage.
 * Editing any option switches to Custom, seeded with the current preset's values.
 * Must be rendered client-side only (the workspace is loaded with ssr: false).
 */
export function useTaskSettings<O extends object>(
  slug: string,
  defaults: O,
  presets: PresetDef<O>[] = [],
  opts: { defaultPreset?: string; defaultTarget?: TargetState } = {},
) {
  const [state, setState] = useState<Stored<O>>(() => {
    const preset = opts.defaultPreset ?? presets[0]?.id ?? 'custom';
    const baseTarget = opts.defaultTarget ?? { enabled: false, value: 200, unit: 'KB' as const };
    // The default preset's own target applies from the first visit (e.g. WhatsApp → under 16 MB).
    const pt = presets.find((p) => p.id === preset)?.target;
    const target = pt ? { ...pt, enabled: true } : pt === null ? { ...baseTarget, enabled: false } : baseTarget;
    return load(slug, { preset, custom: defaults, target }, presets);
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY(slug), JSON.stringify(state));
    } catch {
      /* storage blocked or full: settings simply aren't remembered */
    }
  }, [slug, state]);

  const active = presets.find((p) => p.id === state.preset && !p.disabled);
  const values: O = active ? { ...defaults, ...active.values } : state.custom;

  const selectPreset = useCallback(
    (id: string) => {
      setState((s) => {
        // Custom keeps its own remembered values (full quality on first use).
        if (id === 'custom') return { ...s, preset: 'custom' };
        const p = presets.find((x) => x.id === id);
        if (!p) return s;
        const target = p.target ? { ...p.target, enabled: true } : p.target === null ? { ...s.target, enabled: false } : s.target;
        return { ...s, preset: id, target };
      });
    },
    [presets],
  );

  const set = useCallback(
    <K extends keyof O>(k: K, v: O[K]) => {
      setState((s) => {
        const p = presets.find((x) => x.id === s.preset);
        const base = p ? { ...defaults, ...p.values } : s.custom;
        return { ...s, preset: 'custom', custom: { ...base, [k]: v } };
      });
    },
    [presets, defaults],
  );

  const setTarget = useCallback((t: Partial<TargetState>) => setState((s) => ({ ...s, target: { ...s.target, ...t } })), []);

  return { preset: active ? state.preset : 'custom', opts: values, custom: state.custom, set, selectPreset, target: state.target, setTarget };
}

export type TaskSettings<O extends object> = ReturnType<typeof useTaskSettings<O>>;

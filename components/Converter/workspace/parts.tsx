'use client';

import { useId, useState, type ReactNode } from 'react';
import { Check, ChevronDown, SlidersHorizontal, Target } from 'lucide-react';
import { Input, Label } from '@/components/ui/input';
import { cn, formatBytes } from '@/lib/utils';
import { Toggle } from '../shared/controls';
import type { PresetDef, SizeUnit, TargetState } from './useTaskSettings';

/** Selectable goal cards. "Custom" is appended automatically when `custom` is given. */
export function PresetCards<O>({
  label = 'Goal',
  presets,
  value,
  onChange,
  custom,
  columns = 2,
}: {
  label?: ReactNode;
  presets: PresetDef<O>[];
  value: string;
  onChange: (id: string) => void;
  custom?: { title?: string; outcome: string };
  columns?: 1 | 2;
}) {
  const items = custom
    ? [...presets, { id: 'custom', title: custom.title ?? 'Custom', outcome: custom.outcome, values: {} } as PresetDef<O>]
    : presets;
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      <div role="radiogroup" className={cn('grid gap-2', columns === 2 ? 'grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : 'grid-cols-1')}>
        {items.map((p) => {
          const active = p.id === value;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={p.disabled}
              title={p.disabled ? p.disabledReason : undefined}
              onClick={() => onChange(p.id)}
              className={cn(
                'relative flex min-h-[60px] flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45',
                active ? 'border-accent/45 bg-accent/[0.07]' : 'border-border bg-surface hover:border-accent/25',
              )}
            >
              <span className="flex w-full items-center gap-1.5 pr-5">
                <span className={cn('text-[13px] font-semibold', active ? 'text-accent' : 'text-fg')}>{p.title}</span>
                {p.badge && <span className="rounded-full bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent">{p.badge}</span>}
              </span>
              <span className={cn('mt-0.5 text-xs leading-snug', active ? 'text-accent/80' : 'text-muted')}>
                {p.disabled && p.disabledReason ? p.disabledReason : p.outcome}
              </span>
              {active && (
                <span className="absolute right-2.5 top-2.5 grid size-4 place-items-center rounded-full bg-accent text-white">
                  <Check className="size-2.5" strokeWidth={3.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** "Fit under [N] [KB|MB]" */
export function TargetSize({
  value,
  onChange,
  hint,
  disabled,
  disabledReason,
  examples,
}: {
  value: TargetState;
  onChange: (t: Partial<TargetState>) => void;
  hint?: ReactNode;
  disabled?: boolean;
  disabledReason?: string;
  examples?: { label: string; value: number; unit: SizeUnit }[];
}) {
  const id = useId();
  const bytes = value.value * (value.unit === 'MB' ? 1048576 : 1024);
  return (
    <div className={cn('space-y-2.5 rounded-xl border border-border-soft bg-surface-2/60 p-3', disabled && 'opacity-60')}>
      <Toggle
        checked={value.enabled && !disabled}
        disabled={disabled}
        onChange={(v) => onChange({ enabled: v })}
        label={
          <span className="inline-flex items-center gap-1.5">
            <Target className="size-3.5 text-accent" /> Fit under a file size
          </span>
        }
        hint={disabled ? disabledReason : hint}
      />
      {value.enabled && !disabled && (
        <>
          <div className="flex items-center gap-2">
            <label htmlFor={id} className="text-[13px] text-muted">
              Under
            </label>
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              className="h-9 w-24"
              value={Number.isFinite(value.value) ? value.value : ''}
              onChange={(e) => onChange({ value: Math.max(0, Number(e.target.value)) })}
              aria-label="Target size"
            />
            <div role="radiogroup" aria-label="Unit" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              {(['KB', 'MB'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  role="radio"
                  aria-checked={value.unit === u}
                  onClick={() => onChange({ unit: u })}
                  className={cn(
                    'h-7 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                    value.unit === u ? 'bg-accent/[0.09] text-accent' : 'text-muted hover:text-fg',
                  )}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          {examples && (
            <div className="flex flex-wrap gap-1.5">
              {examples.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => onChange({ value: ex.value, unit: ex.unit })}
                  className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent/30 hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          )}
          {bytes > 0 && <p className="text-xs text-muted">Each file will be made smaller than {formatBytes(bytes)}.</p>}
        </>
      )}
    </div>
  );
}

/** Collapsed-by-default section for detailed options. */
export function Advanced({ children, label = 'Advanced settings', defaultOpen = false }: { children: ReactNode; label?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="border-t border-border-soft pt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-[13px] font-medium text-fg transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted" /> {label}
        </span>
        <ChevronDown className={cn('size-4 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      <div id={id} hidden={!open} className="space-y-5 pt-3">
        {children}
      </div>
    </div>
  );
}

/** Compact "what you'll get" line under the goal cards. */
export function Summary({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-accent/[0.05] px-3 py-2 text-xs leading-relaxed text-accent">{children}</p>;
}

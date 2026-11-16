'use client';

import { useId, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface Choice<T extends string> {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  title?: string;
}

/** Grid of selectable chips (formats, presets). */
export function ChoiceGroup<T extends string>({
  label,
  value,
  onChange,
  options,
  columns = 3,
  disabled,
}: {
  label?: ReactNode;
  value: T;
  onChange: (v: T) => void;
  options: Choice<T>[];
  columns?: 2 | 3 | 4;
  disabled?: boolean;
}) {
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-3 min-[420px]:grid-cols-4' }[columns];
  return (
    <div className="flex flex-col gap-1.5">
      {label && <Label>{label}</Label>}
      <div role="radiogroup" className={cn('grid gap-1.5', cols)}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={o.title}
              disabled={disabled || o.disabled}
              onClick={() => onChange(o.value)}
              className={cn(
                'flex min-h-10 flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45',
                active
                  ? 'border-accent/40 bg-accent/[0.07] text-accent'
                  : 'border-border bg-surface text-fg hover:border-accent/25 hover:text-accent',
              )}
            >
              <span>{o.label}</span>
              {o.hint && <span className={cn('text-[11px] font-normal', active ? 'text-accent/75' : 'text-subtle')}>{o.hint}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn('flex cursor-pointer items-start gap-2.5', disabled && 'cursor-not-allowed opacity-50')}>
      <span className="relative mt-0.5 grid size-[18px] shrink-0 place-items-center">
        <input
          id={id}
          type="checkbox"
          className="peer size-[18px] cursor-pointer appearance-none rounded-md border border-border-strong bg-surface transition-colors checked:border-accent checked:bg-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-not-allowed"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <Check className="pointer-events-none absolute size-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-fg">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  display,
  hint,
  disabled,
}: {
  label: ReactNode;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  display?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs font-medium tabular-nums text-accent">{display ?? value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-surface-3 accent-[var(--accent)] disabled:cursor-not-allowed"
      />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Small info/warning callout. */
export function Note({ tone = 'neutral', icon, children }: { tone?: 'neutral' | 'warning' | 'danger'; icon?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 text-xs leading-relaxed [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0',
        tone !== 'neutral' && 'rounded-xl px-3 py-2.5',
        tone === 'neutral' && 'text-subtle',
        tone === 'warning' && 'bg-warning-soft text-warning',
        tone === 'danger' && 'bg-danger-soft text-danger',
      )}
    >
      {icon}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Two-column tool layout: inputs/queue left, settings right (stacks on mobile). */
export function ToolLayout({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
      <div className="min-w-0 space-y-4">{main}</div>
      <div className="min-w-0 lg:sticky lg:top-4">{side}</div>
    </div>
  );
}

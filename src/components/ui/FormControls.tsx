'use client';

import { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
}

export function InfoTooltip({ text }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onBlur={() => setOpen(false)}
        aria-label="Field explanation"
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus:outline-none"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-1.5 w-64 -translate-x-1/2 rounded-md border border-[var(--border-strong)] bg-[var(--text-primary)] px-2.5 py-2 text-[11px] leading-relaxed font-normal text-white shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}

interface NumericInputProps {
  id?: string;
  value: number | null;
  onChange: (value: number) => void;
  onChangeNullable?: (value: number | null) => void;
  nullable?: boolean;
  min?: number;
  step?: string;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
  className?: string;
}

export function NumericInput({
  id,
  value,
  onChange,
  onChangeNullable,
  nullable = false,
  min = 0,
  step = 'any',
  placeholder,
  prefix,
  suffix,
  disabled = false,
  className = '',
}: NumericInputProps) {
  const [draft, setDraft] = useState<string>(
    value === null || value === undefined ? '' : String(value)
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value === null || value === undefined ? '' : String(value));
    }
  }, [value, focused]);

  const handleChange = (raw: string) => {
    setDraft(raw);
    if (raw.trim() === '') {
      if (nullable && onChangeNullable) {
        onChangeNullable(null);
      } else {
        onChange(0);
      }
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = min !== undefined ? Math.max(min, parsed) : parsed;
    if (nullable && onChangeNullable) {
      onChangeNullable(clamped);
    } else {
      onChange(clamped);
    }
  };

  return (
    <div
      className={`flex h-9 items-center rounded-md border border-[var(--border-hairline)] bg-white px-2.5 transition-colors focus-within:border-[var(--text-primary)] ${
        disabled ? 'bg-[var(--bg-subtle)] opacity-60' : ''
      } ${className}`}
    >
      {prefix && (
        <span className="mr-1.5 select-none text-xs font-medium text-[var(--text-muted)]">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="number"
        min={min}
        step={step}
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          if (draft.trim() === '' && !nullable) {
            setDraft('0');
          }
        }}
        onChange={(e) => handleChange(e.target.value)}
        className="w-full bg-transparent text-sm font-medium text-[var(--text-primary)] tabular-nums focus:outline-none"
      />
      {suffix && (
        <span className="ml-1.5 select-none text-xs font-medium text-[var(--text-muted)]">
          {suffix}
        </span>
      )}
    </div>
  );
}

interface FieldLabelProps {
  htmlFor?: string;
  label: string;
  tooltip?: string;
  hint?: string;
}

export function FieldLabel({ htmlFor, label, tooltip, hint }: FieldLabelProps) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)]"
      >
        {label}
        {tooltip && <InfoTooltip text={tooltip} />}
      </label>
      {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </div>
  );
}

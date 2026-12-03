"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function format(value: number, step: number): string {
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return String(Number(value.toFixed(decimals)));
}

/**
 * A number input that tolerates half-typed values: valid in-range entries are
 * applied as you type; anything else is clamped when the field loses focus.
 */
export function NumberField({
  value,
  min,
  max,
  step,
  onChange,
  id,
  unit,
  className,
  ariaLabel,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  id?: string;
  unit?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(() => format(value, step));
  const [seen, setSeen] = useState(value);
  const [focused, setFocused] = useState(false);
  if (seen !== value) {
    setSeen(value);
    if (!focused || Number(text) !== value) setText(format(value, step));
  }

  const commit = () => {
    const parsed = Number(text);
    const next = Number.isFinite(parsed) && text.trim() !== "" ? Math.min(max, Math.max(min, parsed)) : value;
    setText(format(next, step));
    if (next !== value) onChange(next);
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          const parsed = Number(raw);
          if (raw.trim() !== "" && Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onChange(parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        className={cn("h-8 text-sm", unit && "pr-9")}
      />
      {unit ? (
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {unit}
        </span>
      ) : null}
    </div>
  );
}

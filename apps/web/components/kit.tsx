import {
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CircleX,
  ExternalLink,
  Info,
  ShieldCheck,
  ShieldOff,
  ShieldQuestionMark,
  TriangleExclamationPoint,
} from "lucide-react";
import type { ReactNode } from "react";

import type { CheckStatus, Source, Verification } from "@/lib/api/types";
import { cn } from "@/lib/utils";

// ------------------------------------------------------------ verification

const VERIFICATION: Record<
  Verification,
  { label: string; hint: string; icon: typeof ShieldCheck; className: string }
> = {
  verified: {
    label: "Verified",
    hint: "Read in the legal text or measured from official data.",
    icon: ShieldCheck,
    className: "border-solid border-emerald-600/40 bg-emerald-50 text-emerald-800",
  },
  provisional: {
    label: "Provisional",
    hint: "An assumption or interpretation that needs confirmation.",
    icon: ShieldQuestionMark,
    className: "border-dashed border-amber-600/60 bg-amber-50 text-amber-900",
  },
  missing: {
    label: "Missing",
    hint: "Information the tool does not have; this check was not performed.",
    icon: ShieldOff,
    className: "border-dotted border-zinc-500/70 bg-zinc-100 text-zinc-700",
  },
};

export function verificationHint(status: Verification): string {
  return VERIFICATION[status]?.hint ?? "";
}

/**
 * One visual language for the three evidence states, legible without colour:
 * solid border + shield-check, dashed + shield-question, dotted + shield-off.
 */
export function VerificationBadge({
  status,
  compact = false,
  className,
}: {
  status: Verification;
  compact?: boolean;
  className?: string;
}) {
  const spec = VERIFICATION[status] ?? VERIFICATION.missing;
  const Icon = spec.icon;
  return (
    <span
      title={`${spec.label}: ${spec.hint}`}
      data-verification={status}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border text-[11px] font-medium leading-none",
        compact ? "w-5 justify-center" : "px-1.5",
        spec.className,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {compact ? <span className="sr-only">{spec.label}</span> : spec.label}
    </span>
  );
}

export function VerificationLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1">
        <VerificationBadge status="verified" /> from the legal text or official data
      </span>
      <span className="inline-flex items-center gap-1">
        <VerificationBadge status="provisional" /> assumption to confirm
      </span>
      <span className="inline-flex items-center gap-1">
        <VerificationBadge status="missing" /> not available, not checked
      </span>
    </p>
  );
}

// ------------------------------------------------------------------ status

const STATUS: Record<CheckStatus, { label: string; icon: typeof CircleCheck; className: string }> = {
  pass: { label: "Pass", icon: CircleCheck, className: "text-emerald-600" },
  fail: { label: "Fail", icon: CircleX, className: "text-red-600" },
  warning: { label: "Warning", icon: TriangleExclamationPoint, className: "text-amber-600" },
  info: { label: "Information", icon: Info, className: "text-sky-700" },
  not_checked: { label: "Not checked", icon: CircleDashed, className: "text-zinc-400" },
};

export function statusLabel(status: CheckStatus): string {
  return STATUS[status]?.label ?? "Not checked";
}

export function StatusIcon({ status, className }: { status: CheckStatus; className?: string }) {
  const spec = STATUS[status] ?? STATUS.not_checked;
  const Icon = spec.icon;
  return (
    <span title={spec.label} className={cn("inline-flex shrink-0", spec.className, className)}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{spec.label}</span>
    </span>
  );
}

export function StatusLegend() {
  const order: CheckStatus[] = ["pass", "fail", "warning", "info", "not_checked"];
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {order.map((s) => (
        <span key={s} className="inline-flex items-center gap-1">
          <span aria-hidden className="inline-flex">
            <StatusIcon status={s} className="[&_svg]:size-3.5" />
          </span>
          {STATUS[s].label}
        </span>
      ))}
    </p>
  );
}

export function PassBadge({ passes }: { passes: boolean }) {
  const Icon = passes ? CircleCheck : CircleX;
  return (
    <span
      className={cn(
        // May wrap to two lines in a narrow concept column, so no fixed height or pill ends.
        "inline-flex min-h-5 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-[1.15]",
        passes ? "bg-emerald-700 text-white" : "bg-red-700 text-white",
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {passes ? "Passes checks" : "Fails"}
    </span>
  );
}

// ------------------------------------------------------------------ layout

export function Section({
  title,
  eyebrow,
  aside,
  children,
  className,
  testId,
  id,
  collapsible = false,
}: {
  title: string;
  eyebrow?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
  /** Anchor for the summary bar's jump links. */
  id?: string;
  /** Folded away until opened; for reference material below the answer. */
  collapsible?: boolean;
}) {
  const heading = (
    <h2 className="flex items-baseline gap-2 text-[13px] font-semibold tracking-tight text-foreground">
      {eyebrow ? (
        <span className="text-[11px] font-medium text-muted-foreground">{eyebrow}</span>
      ) : null}
      {title}
    </h2>
  );
  return (
    <section
      id={id}
      className={cn("border-b border-border px-5 py-5", id && "scroll-mt-16", className)}
      data-testid={testId}
    >
      {collapsible ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 rounded-sm [&::-webkit-details-marker]:hidden">
            {heading}
            <span className="flex items-baseline gap-2">
              {aside}
              <ChevronDown
                className="size-3.5 self-center text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden
              />
            </span>
          </summary>
          <div className="mt-3">{children}</div>
        </details>
      ) : (
        <>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            {heading}
            {aside}
          </div>
          {children}
        </>
      )}
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium leading-snug text-foreground">{value}</dd>
      {sub ? <dd className="text-[11px] leading-snug text-muted-foreground">{sub}</dd> : null}
    </div>
  );
}

const CALLOUT = {
  error: { icon: CircleX, className: "border-red-200 bg-red-50 text-red-900", iconClass: "text-red-600" },
  warning: {
    icon: TriangleExclamationPoint,
    className: "border-amber-200 bg-amber-50 text-amber-950",
    iconClass: "text-amber-600",
  },
  info: { icon: Info, className: "border-sky-200 bg-sky-50 text-sky-950", iconClass: "text-sky-700" },
} as const;

export function Callout({
  tone,
  title,
  children,
  className,
  role,
}: {
  tone: keyof typeof CALLOUT;
  title?: string;
  children?: ReactNode;
  className?: string;
  role?: "alert" | "status";
}) {
  const spec = CALLOUT[tone];
  const Icon = spec.icon;
  return (
    <div
      role={role}
      className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5 text-xs leading-relaxed", spec.className, className)}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", spec.iconClass)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

export function SourceLine({ source, className }: { source: Source; className?: string }) {
  const href = safeHref(source.url);
  const text = source.clause ? `${source.instrument}, clause ${source.clause}` : source.instrument;
  return (
    <span className={cn("text-[11px] leading-snug text-muted-foreground", className)}>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-baseline gap-1 underline decoration-border underline-offset-2 hover:text-foreground"
        >
          {text}
          <ExternalLink className="size-3 shrink-0 self-center" aria-hidden />
        </a>
      ) : (
        text
      )}
    </span>
  );
}

export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="h-3 animate-pulse rounded bg-muted"
          style={{ width: `${88 - i * 14}%` }}
        />
      ))}
    </div>
  );
}

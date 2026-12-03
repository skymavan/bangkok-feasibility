"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";

import { Callout, Section, StatusIcon } from "@/components/kit";
import type { OverlayHit } from "@/lib/api/types";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

function safeHref(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

function OverlayDetail({ hit }: { hit: OverlayHit }) {
  const href = safeHref(hit.url);
  return (
    <div className="text-xs leading-relaxed">
      <p className="font-semibold" lang="th">
        {hit.name_th}
        {hit.code ? <span className="ml-1.5 font-normal opacity-70">({hit.code})</span> : null}
      </p>
      {hit.area_th ? (
        <p className="opacity-80" lang="th">
          {hit.area_th}
        </p>
      ) : null}
      {hit.note ? <p>{hit.note}</p> : null}
      <p className="opacity-80">
        {hit.gazette_th ? <span lang="th">{hit.gazette_th}</span> : null}
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className={cn(
              "inline-flex items-center gap-1 underline underline-offset-2",
              hit.gazette_th && "ml-2",
            )}
          >
            Read the ordinance
            <ExternalLink className="size-3" aria-hidden />
          </a>
        ) : null}
      </p>
    </div>
  );
}

/** Area ordinances whose mapped area contains the plot. `null` means the map was unavailable. */
export function OverlaysCard() {
  const overlays = useAppStore((s) => s.analysis?.overlays);
  const hasAnalysis = useAppStore((s) => Boolean(s.analysis?.ok));
  const [open, setOpen] = useState(false);
  if (!hasAnalysis || overlays === undefined) return null;

  if (overlays === null) {
    return (
      <Section title="Area ordinances" testId="overlays-card">
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <StatusIcon status="not_checked" className="mt-0.5" />
          The ordinance map could not be read, so area ordinances were not checked for this plot.
        </p>
      </Section>
    );
  }

  const affecting = overlays.filter((o) => o.affects_residential);
  const others = overlays.filter((o) => !o.affects_residential);

  return (
    <Section title="Area ordinances" testId="overlays-card">
      {affecting.length ? (
        <div className="space-y-2">
          {affecting.map((hit) => (
            <Callout key={`${hit.code}:${hit.name_th}`} tone="warning">
              <OverlayDetail hit={hit} />
            </Callout>
          ))}
        </div>
      ) : (
        <p className="flex items-start gap-2 text-xs leading-relaxed">
          <StatusIcon status="pass" className="mt-0.5" />
          No area ordinance affecting housing on this plot
        </p>
      )}
      {others.length ? (
        <div className="mt-2.5">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <ChevronRight
              className={cn("size-3.5 transition-transform", open && "rotate-90")}
              aria-hidden
            />
            Also inside {others.length} other ordinance area{others.length > 1 ? "s" : ""} (no
            effect on housing)
          </button>
          {open ? (
            <ul className="mt-2 space-y-2.5 border-l-2 border-border pl-3 text-muted-foreground">
              {others.map((hit) => (
                <li key={`${hit.code}:${hit.name_th}`}>
                  <OverlayDetail hit={hit} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}

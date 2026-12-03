"use client";

import { ChevronRight, Eye } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";

import {
  Callout,
  PassBadge,
  Section,
  SourceLine,
  StatusIcon,
  StatusLegend,
  VerificationBadge,
  statusLabel,
} from "@/components/kit";
import type { CheckItem, Concept } from "@/lib/api/types";
import {
  type ChecklistRow,
  alignChecklists,
  checklistSummary,
  countStatuses,
  countsText,
  firstFailure,
  sameForAll,
} from "@/lib/checklist";
import { SECTION_ID } from "@/lib/jump";
import { useAppStore } from "@/lib/store";
import {
  formatArea,
  formatCompact,
  formatMetres,
  formatNumber,
  formatPercent,
  shareOfMaximum,
} from "@/lib/units";
import { cn } from "@/lib/utils";

interface MetricContext {
  /** False when the user has chosen to leave parking floors out of FAR. */
  parkingCounts: boolean;
}

interface MetricRow {
  label: string;
  value: (c: Concept) => ReactNode;
  sub?: (c: Concept, context: MetricContext) => ReactNode;
}

const METRICS: MetricRow[] = [
  {
    label: "Floor area",
    value: (c) => formatArea(c.metrics.gfa_m2),
    sub: (c, { parkingCounts }) =>
      shareOfMaximum(
        c.metrics.efficiency_vs_max_gfa_pct,
        !parkingCounts && c.metrics.parking_gfa_m2 > 0,
      ),
  },
  { label: "FAR used", value: (c) => formatCompact(c.metrics.far, 2) },
  {
    label: "Coverage",
    value: (c) => formatPercent(c.metrics.coverage_pct, 0),
    sub: (c) => formatArea(c.metrics.footprint_m2),
  },
  {
    label: "Open space",
    value: (c) => formatArea(c.metrics.open_space_m2),
    sub: (c) => `needs ${formatArea(c.metrics.open_space_required_m2)}`,
  },
  {
    label: "Height",
    value: (c) => formatMetres(c.metrics.height_m),
    sub: (c) => `${formatNumber(c.metrics.storeys)} storeys`,
  },
  {
    label: "Homes",
    value: (c) => `about ${formatNumber(c.metrics.est_units)}`,
    sub: (c) => `${formatArea(c.metrics.residential_gfa_m2)} residential`,
  },
  {
    label: "Parking",
    value: (c) => `${formatNumber(c.metrics.parking_required)} required`,
    sub: (c) => `${formatArea(c.metrics.parking_gfa_m2)} parking floors`,
  },
];

function NumberChip({ n, active }: { n: number; active?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-full text-[11px] font-semibold leading-none",
        active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      {n}
    </span>
  );
}

function gridStyle(count: number): React.CSSProperties {
  return { gridTemplateColumns: `5.25rem repeat(${count}, minmax(5.75rem, 1fr))` };
}

function ConceptHeader({
  concept,
  selected,
  number,
}: {
  concept: Concept;
  selected: boolean;
  number: number;
}) {
  const selectConcept = useAppStore((s) => s.selectConcept);
  const failure = firstFailure(concept);
  // What a pass leaves open: checks that warn, and checks the tool could not run.
  const caveats = countsText(countStatuses(concept.checklist ?? []), ["warning", "not_checked"]);
  return (
    <button
      type="button"
      data-testid="concept-card"
      data-concept={concept.id}
      aria-pressed={selected}
      onClick={() => selectConcept(concept.id)}
      className={cn(
        "flex h-full min-w-0 flex-col items-start gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors",
        selected
          ? "border-primary bg-accent/70 ring-1 ring-primary"
          : "border-border bg-card hover:border-foreground/25",
      )}
    >
      <span className="flex items-start gap-1.5 text-xs font-semibold leading-snug">
        <NumberChip n={number} active={selected} />
        {concept.name}
      </span>
      <span className="text-[11px] leading-snug text-muted-foreground">{concept.strategy}</span>
      <span className="mt-auto flex flex-wrap items-center gap-1 pt-1">
        <PassBadge passes={concept.passes} />
        {selected ? (
          <span className="inline-flex h-5 items-center gap-1 rounded-full bg-primary px-1.5 text-[11px] font-medium leading-none text-primary-foreground">
            <Eye className="size-3" aria-hidden />
            3D
          </span>
        ) : null}
      </span>
      {failure ? (
        <span className="text-[11px] leading-snug text-red-700" data-testid="concept-failure">
          {failure}
        </span>
      ) : null}
      {caveats ? (
        <span className="text-[11px] leading-snug text-muted-foreground">{caveats}</span>
      ) : null}
    </button>
  );
}

function ChecklistDetail({ row, concepts }: { row: ChecklistRow; concepts: readonly Concept[] }) {
  const first = row.items.find((item): item is CheckItem => item !== null);
  if (!first) return null;
  // Identical for every concept: say it once.
  const shared = sameForAll(row);
  const items = shared ? [first] : row.items;
  return (
    <div className="mb-1 space-y-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed">
      {items.map((item, i) =>
        item ? (
          <div key={concepts[i].id} className="flex items-start gap-2">
            <StatusIcon status={item.status} className="mt-0.5" />
            <div className="min-w-0">
              <p className="font-medium">
                {shared ? "All concepts" : concepts[i].name}
                <span className="font-normal text-muted-foreground"> · {statusLabel(item.status)}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Actual</span> {item.actual}
              </p>
              <p>
                <span className="text-muted-foreground">Limit</span> {item.limit}
              </p>
              {item.note ? <p className="text-muted-foreground">{item.note}</p> : null}
            </div>
          </div>
        ) : null,
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
        <VerificationBadge status={first.verification} />
        <SourceLine source={first.source} />
      </div>
    </div>
  );
}

export function Concepts() {
  const concepts = useAppStore((s) => s.analysis?.concepts);
  const selectedId = useAppStore((s) => s.selectedConcept);
  const parkingCounts = useAppStore((s) => s.options.count_parking_in_far);
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => alignChecklists(concepts ?? []), [concepts]);

  if (!concepts) return null;
  if (!concepts.length) {
    return (
      <Section title="Concept designs" testId="concepts" id={SECTION_ID.concepts}>
        <Callout tone="info" title="No concept design fits">
          The rules leave no workable building for this plot and building type. Try a wider road,
          a different building type, or a larger plot.
        </Callout>
      </Section>
    );
  }

  const selected = concepts.find((c) => c.id === selectedId) ?? concepts[0];
  const style = gridStyle(concepts.length);
  const summary = checklistSummary(rows, concepts.indexOf(selected));

  return (
    <Section title="Concept designs" testId="concepts" id={SECTION_ID.concepts}>
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        {concepts.length > 1 ? `${concepts.length} ways` : "One way"} to build within the rules.
        Pick one to see it in 3D.
      </p>
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="min-w-fit">
          <div className="grid items-stretch gap-1.5" style={style}>
            <span />
            {concepts.map((concept, i) => (
              <ConceptHeader
                key={concept.id}
                concept={concept}
                selected={concept.id === selected.id}
                number={i + 1}
              />
            ))}
          </div>

          <dl className="mt-2">
            {METRICS.map((metric) => (
              <div
                key={metric.label}
                className="grid items-baseline gap-1.5 border-b border-border/70 py-1.5 last:border-b-0"
                style={style}
              >
                <dt className="text-[11px] text-muted-foreground">{metric.label}</dt>
                {concepts.map((concept) => (
                  <dd
                    key={concept.id}
                    className={cn(
                      "min-w-0 px-2.5 text-xs font-medium leading-snug",
                      concept.id === selected.id ? "text-foreground" : "text-foreground/80",
                    )}
                  >
                    {metric.value(concept)}
                    {metric.sub ? (
                      <span className="block text-[11px] font-normal text-muted-foreground">
                        {metric.sub(concept, { parkingCounts })}
                      </span>
                    ) : null}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </div>
      </div>

      <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed">
        <span className="font-semibold">{selected.name}.</span> {selected.description}
      </p>

      <div
        className="mb-1 mt-4 grid items-center gap-1.5"
        style={{ gridTemplateColumns: `minmax(8.5rem, 1fr) repeat(${concepts.length}, 2.25rem)` }}
      >
        <h3 className="text-xs font-semibold">Compliance checklist</h3>
        {concepts.map((concept, i) => (
          <span key={concept.id} className="flex justify-center" title={concept.name}>
            <NumberChip n={i + 1} active={concept.id === selected.id} />
          </span>
        ))}
      </div>
      <div className="mb-2">
        <StatusLegend />
      </div>
      <p className="mb-1.5 text-[11px] text-muted-foreground" data-testid="checklist-count">
        <span className="font-medium text-foreground/85">{selected.name}:</span> {summary.text}
      </p>
      <div className="-mx-1 overflow-x-auto px-1">
        <ul className="min-w-fit" data-testid="checklist">
          {summary.rows.map((row) => {
            const expanded = open === row.ruleId;
            return (
              <li key={row.ruleId} className="border-b border-border/70 last:border-b-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : row.ruleId)}
                  className="grid w-full items-center gap-1.5 py-1.5 text-left hover:bg-muted/50"
                  style={{
                    gridTemplateColumns: `minmax(8.5rem, 1fr) repeat(${concepts.length}, 2.25rem)`,
                  }}
                >
                  <span className="flex min-w-0 items-start gap-1 text-xs leading-snug">
                    <ChevronRight
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform",
                        expanded && "rotate-90",
                      )}
                      aria-hidden
                    />
                    {row.label}
                  </span>
                  {row.items.map((item, i) => (
                    <span key={concepts[i].id} className="flex justify-center">
                      {item ? (
                        <StatusIcon status={item.status} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </span>
                  ))}
                </button>
                {expanded ? <ChecklistDetail row={row} concepts={concepts} /> : null}
              </li>
            );
          })}
        </ul>
      </div>
    </Section>
  );
}

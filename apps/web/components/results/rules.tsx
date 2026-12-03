"use client";

import { useMemo } from "react";

import { Section, SourceLine, VerificationBadge } from "@/components/kit";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { RuleCategory, RuleResult } from "@/lib/api/types";
import { isNotEvaluated, ruleCountsText } from "@/lib/checklist";
import { SECTION_ID } from "@/lib/jump";
import { useAppStore } from "@/lib/store";
import { formatCompact } from "@/lib/units";
import { cn } from "@/lib/utils";

const CATEGORY_LABEL: Record<RuleCategory, string> = {
  zoning: "Zoning",
  use: "Permitted use",
  density: "Density",
  open_space: "Open space",
  setback: "Setbacks",
  height: "Height",
  building_class: "Building class",
  access: "Access",
  parking: "Parking",
  environment: "Environment",
  overlay: "Overlays",
};

const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL) as RuleCategory[];

export function groupRules(rules: readonly RuleResult[]): [string, RuleResult[]][] {
  const groups = new Map<string, RuleResult[]>();
  for (const rule of rules) {
    const list = groups.get(rule.category);
    if (list) list.push(rule);
    else groups.set(rule.category, [rule]);
  }
  const rank = (category: string) => {
    const i = CATEGORY_ORDER.indexOf(category as RuleCategory);
    return i === -1 ? CATEGORY_ORDER.length : i;
  };
  return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 text-xs leading-relaxed text-foreground/90">{children}</dd>
    </div>
  );
}

function RuleRow({ rule }: { rule: RuleResult }) {
  return (
    <AccordionItem
      value={rule.id}
      data-applies={rule.applies ? "true" : "false"}
      className={cn(!rule.applies && "text-muted-foreground")}
    >
      <AccordionTrigger className="gap-2 py-2 hover:no-underline [&>svg]:mt-0.5 [&>svg]:size-3.5 [&>svg]:text-muted-foreground">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-xs font-medium leading-snug">
            {rule.title}
            {!rule.applies ? (
              <span className="rounded bg-muted px-1 py-0.5 text-[11px] font-medium text-muted-foreground">
                {isNotEvaluated(rule) ? "not evaluated" : "does not apply"}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-xs font-normal leading-snug text-muted-foreground">
            {rule.result}
          </span>
        </span>
        <VerificationBadge status={rule.verification} compact className="mt-0.5" />
      </AccordionTrigger>
      <AccordionContent className="pb-3">
        <dl className="space-y-2.5 rounded-lg bg-muted/60 px-3 py-2.5">
          <Detail label="Source">
            <SourceLine source={rule.source} className="text-xs text-foreground/90" />
            <span className="ml-2 inline-flex align-middle">
              <VerificationBadge status={rule.verification} />
            </span>
          </Detail>
          {rule.conditions ? <Detail label="Applies when">{rule.conditions}</Detail> : null}
          {rule.calculation ? <Detail label="Calculation">{rule.calculation}</Detail> : null}
          {typeof rule.value === "number" ? (
            <Detail label="Value">
              {formatCompact(rule.value, 2)}
              {rule.unit ? ` ${rule.unit}` : ""}
            </Detail>
          ) : null}
        </dl>
      </AccordionContent>
    </AccordionItem>
  );
}

export function RulesList() {
  const rules = useAppStore((s) => s.analysis?.rules);
  const groups = useMemo(() => groupRules(rules ?? []), [rules]);
  if (!rules?.length) return null;

  return (
    <Section
      title="Rules"
      testId="rules"
      id={SECTION_ID.rules}
      collapsible
      aside={<span className="text-[11px] text-muted-foreground">{ruleCountsText(rules)}</span>}
    >
      <div className="space-y-3.5">
        {groups.map(([category, list]) => (
          <div key={category}>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {CATEGORY_LABEL[category as RuleCategory] ?? category}
            </h3>
            <Accordion type="multiple">
              {list.map((rule) => (
                <RuleRow key={rule.id} rule={rule} />
              ))}
            </Accordion>
          </div>
        ))}
      </div>
    </Section>
  );
}

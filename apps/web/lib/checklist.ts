/** Arranging the backend's compliance checklists for display. No rule is evaluated here. */

import type { CheckItem, CheckStatus, Concept } from "@/lib/api/types";

export interface ChecklistRow {
  ruleId: string;
  label: string;
  items: (CheckItem | null)[];
}

/** Lines the concepts' checklists up by rule, in first-seen order. */
export function alignChecklists(concepts: readonly Concept[]): ChecklistRow[] {
  const rows = new Map<string, ChecklistRow>();
  concepts.forEach((concept, ci) => {
    for (const item of concept.checklist ?? []) {
      let row = rows.get(item.rule_id);
      if (!row) {
        row = { ruleId: item.rule_id, label: item.label, items: concepts.map(() => null) };
        rows.set(item.rule_id, row);
      }
      if (!row.items[ci]) row.items[ci] = item;
    }
  });
  return [...rows.values()];
}

/** What needs attention comes first. */
const ATTENTION_ORDER: CheckStatus[] = ["fail", "warning", "not_checked", "info", "pass"];
/** The order the counts are read out in. */
const COUNT_ORDER: CheckStatus[] = ["pass", "fail", "warning", "not_checked", "info"];

const COUNT_LABEL: Record<CheckStatus, [one: string, many: string]> = {
  pass: ["pass", "pass"],
  fail: ["fail", "fail"],
  warning: ["warning", "warnings"],
  not_checked: ["not checked", "not checked"],
  info: ["information", "information"],
};

export type StatusCounts = Record<CheckStatus, number>;

export function countStatuses(items: readonly (CheckItem | null)[]): StatusCounts {
  const counts: StatusCounts = { pass: 0, fail: 0, warning: 0, not_checked: 0, info: 0 };
  for (const item of items) {
    if (item && item.status in counts) counts[item.status] += 1;
  }
  return counts;
}

/** "13 pass · 1 fail · 1 not checked"; statuses with nothing to report are left out. */
export function countsText(
  counts: StatusCounts,
  statuses: readonly CheckStatus[] = COUNT_ORDER,
): string {
  return COUNT_ORDER.filter((s) => statuses.includes(s) && counts[s] > 0)
    .map((s) => `${counts[s]} ${COUNT_LABEL[s][counts[s] === 1 ? 0 : 1]}`)
    .join(" · ");
}

function attentionRank(row: ChecklistRow): number {
  let rank = ATTENTION_ORDER.length;
  for (const item of row.items) {
    if (!item) continue;
    const i = ATTENTION_ORDER.indexOf(item.status);
    if (i !== -1 && i < rank) rank = i;
  }
  return rank;
}

/**
 * Rows ordered by the worst status any concept has on them (so the order does
 * not jump when another concept is selected), with the selected concept's counts.
 */
export function checklistSummary(
  rows: readonly ChecklistRow[],
  conceptIndex: number,
): { rows: ChecklistRow[]; counts: StatusCounts; text: string } {
  const ranked = rows.map((row, i) => ({ row, rank: attentionRank(row), i }));
  ranked.sort((a, b) => a.rank - b.rank || a.i - b.i);
  const counts = countStatuses(rows.map((row) => row.items[conceptIndex] ?? null));
  return { rows: ranked.map((r) => r.row), counts, text: countsText(counts) };
}

/** The first failing check as "label: what was found", or null. */
export function firstFailure(concept: Concept): string | null {
  const failed = (concept.checklist ?? []).find((item) => item.status === "fail");
  return failed ? `${failed.label}: ${failed.actual}` : null;
}

/** True when two or more concepts share one identical result for this rule. */
export function sameForAll(row: ChecklistRow): boolean {
  const [first, ...rest] = row.items;
  if (!first || !rest.length) return false;
  return rest.every(
    (item) =>
      item !== null &&
      item.status === first.status &&
      item.actual === first.actual &&
      item.limit === first.limit &&
      (item.note ?? null) === (first.note ?? null),
  );
}

/** "3 concepts pass checks", "1 of 3 concepts passes checks", "No concept passes checks". */
export function conceptsStatus(concepts: readonly Pick<Concept, "passes">[]): {
  passing: number;
  total: number;
  text: string;
} {
  const total = concepts.length;
  const passing = concepts.filter((c) => c.passes).length;
  let text: string;
  if (!total) text = "No concept fits";
  else if (!passing) text = "No concept passes checks";
  else {
    const verb = passing === 1 ? "passes" : "pass";
    text =
      passing === total
        ? `${total} concept${total === 1 ? "" : "s"} ${verb} checks`
        : `${passing} of ${total} concepts ${verb} checks`;
  }
  return { passing, total, text };
}

interface RuleFlags {
  applies: boolean;
  verification: string;
}

/** A rule the tool could not evaluate, as opposed to one that does not apply here. */
export function isNotEvaluated(rule: RuleFlags): boolean {
  return !rule.applies && rule.verification === "missing";
}

/** "14 applied · 4 not applicable · 7 not evaluated". */
export function ruleCountsText(rules: readonly RuleFlags[]): string {
  const applied = rules.filter((r) => r.applies).length;
  const notEvaluated = rules.filter(isNotEvaluated).length;
  const notApplicable = rules.length - applied - notEvaluated;
  return [
    applied ? `${applied} applied` : "",
    notApplicable ? `${notApplicable} not applicable` : "",
    notEvaluated ? `${notEvaluated} not evaluated` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

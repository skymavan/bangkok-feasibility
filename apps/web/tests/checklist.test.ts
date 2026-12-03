import { describe, expect, it } from "vitest";

import type { CheckItem, CheckStatus, Concept } from "@/lib/api/types";
import {
  alignChecklists,
  checklistSummary,
  conceptsStatus,
  countStatuses,
  countsText,
  firstFailure,
  ruleCountsText,
  sameForAll,
} from "@/lib/checklist";

function item(rule_id: string, status: CheckStatus, actual = "a", limit = "l"): CheckItem {
  return { rule_id, label: `Label ${rule_id}`, status, actual, limit, note: null } as CheckItem;
}

function concept(id: string, checklist: CheckItem[]): Concept {
  return { id, name: id, checklist } as unknown as Concept;
}

describe("checklistSummary", () => {
  const concepts = [
    concept("a", [
      item("r.pass", "pass"),
      item("r.info", "info"),
      item("r.unchecked", "not_checked"),
      item("r.warn", "warning"),
      item("r.fail", "pass"),
    ]),
    concept("b", [
      item("r.pass", "pass"),
      item("r.info", "info"),
      item("r.unchecked", "not_checked"),
      item("r.warn", "pass"),
      item("r.fail", "fail"),
    ]),
  ];
  const rows = alignChecklists(concepts);

  it("puts the rows that need attention first: fail, warning, not checked, information, pass", () => {
    const { rows: sorted } = checklistSummary(rows, 0);
    expect(sorted.map((r) => r.ruleId)).toEqual([
      "r.fail",
      "r.warn",
      "r.unchecked",
      "r.info",
      "r.pass",
    ]);
  });

  it("keeps the same order whichever concept is selected", () => {
    expect(checklistSummary(rows, 0).rows).toEqual(checklistSummary(rows, 1).rows);
  });

  it("counts the selected concept's own statuses", () => {
    expect(checklistSummary(rows, 0).text).toBe("2 pass · 1 warning · 1 not checked · 1 information");
    expect(checklistSummary(rows, 1).text).toBe("2 pass · 1 fail · 1 not checked · 1 information");
  });
});

describe("countsText", () => {
  it("can be limited to some statuses and pluralises warnings", () => {
    const counts = countStatuses([
      item("x", "warning"),
      item("y", "warning"),
      item("z", "not_checked"),
      item("w", "pass"),
    ]);
    expect(countsText(counts, ["warning", "not_checked"])).toBe("2 warnings · 1 not checked");
    expect(countsText(countStatuses([item("w", "pass")]), ["warning", "not_checked"])).toBe("");
  });
});

describe("firstFailure", () => {
  it("names the first failing check and what was found", () => {
    const c = concept("a", [item("ok", "pass"), item("road", "fail", "no side marked")]);
    expect(firstFailure(c)).toBe("Label road: no side marked");
  });

  it("is null when nothing fails", () => {
    expect(firstFailure(concept("a", [item("ok", "pass")]))).toBeNull();
  });
});

describe("sameForAll", () => {
  it("is true when every concept has the same status, actual, limit and note", () => {
    const rows = alignChecklists([
      concept("a", [item("r", "fail", "no side marked")]),
      concept("b", [item("r", "fail", "no side marked")]),
    ]);
    expect(sameForAll(rows[0])).toBe(true);
  });

  it("is false when a figure differs or a concept lacks the check", () => {
    const differs = alignChecklists([
      concept("a", [item("r", "pass", "100 m²")]),
      concept("b", [item("r", "pass", "120 m²")]),
    ]);
    expect(sameForAll(differs[0])).toBe(false);
    const missing = alignChecklists([concept("a", [item("r", "pass")]), concept("b", [])]);
    expect(sameForAll(missing[0])).toBe(false);
  });

  it("is false for a single concept, which needs no 'all concepts' wording", () => {
    expect(sameForAll(alignChecklists([concept("a", [item("r", "pass")])])[0])).toBe(false);
  });
});

describe("conceptsStatus", () => {
  const c = (passes: boolean) => ({ passes }) as unknown as Concept;

  it("says how many concepts pass", () => {
    expect(conceptsStatus([c(true), c(true), c(true)])).toEqual({
      passing: 3,
      total: 3,
      text: "3 concepts pass checks",
    });
    expect(conceptsStatus([c(true)]).text).toBe("1 concept passes checks");
    expect(conceptsStatus([c(true), c(false), c(false)]).text).toBe("1 of 3 concepts passes checks");
    expect(conceptsStatus([c(true), c(true), c(false)]).text).toBe("2 of 3 concepts pass checks");
  });

  it("says so when none pass or none fit", () => {
    expect(conceptsStatus([c(false), c(false)]).text).toBe("No concept passes checks");
    expect(conceptsStatus([]).text).toBe("No concept fits");
  });
});

describe("ruleCountsText", () => {
  const r = (applies: boolean) => ({ applies });

  it("separates the rules that apply from those that do not", () => {
    const rules = [...Array.from({ length: 14 }, () => r(true)), ...Array.from({ length: 6 }, () => r(false))];
    expect(ruleCountsText(rules)).toBe("14 applied · 6 not applicable");
  });

  it("leaves out an empty half", () => {
    expect(ruleCountsText([r(true), r(true)])).toBe("2 applied");
  });
});

"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { Section } from "@/components/kit";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Switch } from "@/components/ui/switch";
import type { AnalysisOptions, BuildingType } from "@/lib/api/types";
import { DEFAULT_OPTIONS, OPTION_LIMITS } from "@/lib/request";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TYPES = [
  { value: "condominium", label: "Condominium", testId: "type-condominium" },
  { value: "detached_house", label: "Detached house", testId: "type-detached_house" },
] as const satisfies readonly { value: BuildingType; label: string; testId: string }[];

type StationChoice = "measure" | "yes" | "no";

function stationChoice(override: AnalysisOptions["station_override"]): StationChoice {
  return override === true ? "yes" : override === false ? "no" : "measure";
}

function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="block text-xs font-medium text-foreground">
          {label}
        </label>
        {hint ? <p className="text-xs leading-snug text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Stacked({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-foreground">{label}</p>
      {hint ? <p className="mb-1.5 text-xs leading-snug text-muted-foreground">{hint}</p> : null}
      <div className={hint ? undefined : "mt-1.5"}>{children}</div>
    </div>
  );
}

function countChanged(options: AnalysisOptions): number {
  return (Object.keys(DEFAULT_OPTIONS) as (keyof AnalysisOptions)[]).filter(
    (key) => (options[key] ?? null) !== (DEFAULT_OPTIONS[key] ?? null),
  ).length;
}

export function BuildingSection() {
  const buildingType = useAppStore((s) => s.buildingType);
  const setBuildingType = useAppStore((s) => s.setBuildingType);
  const options = useAppStore((s) => s.options);
  const setOptions = useAppStore((s) => s.setOptions);
  const resetOptions = useAppStore((s) => s.resetOptions);
  const [open, setOpen] = useState(false);
  const ids = useId();
  const changed = countChanged(options);

  return (
    <Section title="Building" eyebrow="3" testId="building-section">
      <Segmented
        ariaLabel="Building type"
        value={buildingType}
        options={TYPES}
        onChange={setBuildingType}
      />

      <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
        <CollapsibleTrigger
          data-testid="assumptions-toggle"
          className="flex w-full items-center justify-between rounded-md py-1 text-xs font-medium text-foreground/80 hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            Assumptions
            {changed ? (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
                {changed} changed
              </span>
            ) : (
              <span className="font-normal text-muted-foreground">defaults</span>
            )}
          </span>
          <ChevronDown
            className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-3 space-y-4 rounded-xl border border-border bg-card p-3">
            <Field label="Floor-to-floor height" htmlFor={`${ids}-ftf`}>
              <NumberField
                id={`${ids}-ftf`}
                value={options.floor_to_floor_m}
                {...OPTION_LIMITS.floor_to_floor_m}
                unit="m"
                className="w-24"
                onChange={(value) => setOptions({ floor_to_floor_m: value })}
              />
            </Field>
            <Field label="Average unit size" htmlFor={`${ids}-unit`}>
              <NumberField
                id={`${ids}-unit`}
                value={options.avg_unit_area_m2}
                {...OPTION_LIMITS.avg_unit_area_m2}
                unit="m²"
                className="w-24"
                onChange={(value) => setOptions({ avg_unit_area_m2: value })}
              />
            </Field>
            <Field
              label="Parking counts toward FAR"
              hint="Include parking floors in the floor area ratio."
              htmlFor={`${ids}-parking`}
            >
              <Switch
                id={`${ids}-parking`}
                checked={options.count_parking_in_far}
                onCheckedChange={(checked: boolean) => setOptions({ count_parking_in_far: checked })}
              />
            </Field>
            <Stacked
              label="Where national regulation and Bangkok ordinance differ"
              hint="Which rule to apply when the two give different figures."
            >
              <Segmented
                size="sm"
                ariaLabel="Conflict policy"
                value={options.conflict_policy}
                options={[
                  { value: "stricter", label: "Stricter of both" },
                  { value: "bma_ordinance", label: "Bangkok ordinance" },
                ]}
                onChange={(value) => setOptions({ conflict_policy: value })}
              />
            </Stacked>
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox
                className="mt-0.5"
                checked={options.road_continuity_confirmed}
                onCheckedChange={(checked: boolean | "indeterminate") =>
                  setOptions({ road_continuity_confirmed: checked === true })
                }
              />
              <span className="text-xs leading-snug">
                <span className="font-medium">
                  The access road keeps its width to a connecting public road
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  Tick once you have confirmed it on site.
                </span>
              </span>
            </label>
            <Stacked label="Within 500 m of a mass-transit station?">
              <Segmented
                size="sm"
                ariaLabel="Station test"
                value={stationChoice(options.station_override)}
                options={[
                  { value: "measure", label: "Measure" },
                  { value: "yes", label: "Treat as yes" },
                  { value: "no", label: "Treat as no" },
                ]}
                onChange={(value: StationChoice) =>
                  setOptions({
                    station_override: value === "measure" ? null : value === "yes",
                  })
                }
              />
            </Stacked>
            <Field label="Include stations under construction" htmlFor={`${ids}-planned`}>
              <Switch
                id={`${ids}-planned`}
                checked={options.include_planned_stations}
                onCheckedChange={(checked: boolean) =>
                  setOptions({ include_planned_stations: checked })
                }
              />
            </Field>
            {changed ? (
              <button
                type="button"
                className="text-[11px] font-medium text-primary underline-offset-2 hover:underline"
                onClick={resetOptions}
              >
                Reset to defaults
              </button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Section>
  );
}

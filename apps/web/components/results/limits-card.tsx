"use client";

import { Section, Stat, StatusIcon } from "@/components/kit";
import { SECTION_ID } from "@/lib/jump";
import { useAppStore } from "@/lib/store";
import { formatArea, formatCompact, formatNumber, formatPercent } from "@/lib/units";

export function LimitsCard() {
  const limits = useAppStore((s) => s.analysis?.limits ?? null);
  const areaM2 = useAppStore((s) => s.analysis?.site?.area_m2);
  if (!limits) return null;

  return (
    <Section title="What the plot can carry" testId="limits-card" id={SECTION_ID.limits}>
      <div className="rounded-xl bg-foreground px-4 py-3.5 text-background">
        <p className="text-[11px] text-background/65">Maximum floor area</p>
        <p className="mt-0.5 text-2xl font-semibold leading-none tracking-tight" data-testid="max-gfa">
          {formatNumber(limits.max_gfa_m2, 0)}
          <span className="ml-1 text-sm font-medium text-background/70">m²</span>
        </p>
        <p className="mt-2 text-xs leading-snug text-background/80">
          Limited by: <span className="font-medium text-background">{limits.binding_constraint}</span>
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5">
        <Stat
          label="By floor area ratio"
          value={formatArea(limits.far_gfa_m2)}
          sub={
            typeof areaM2 === "number"
              ? `FAR ${formatCompact(limits.far, 2)} × ${formatNumber(areaM2, 0)} m² plot`
              : `FAR ${formatCompact(limits.far, 2)}`
          }
        />
        <Stat
          label="By permitted use"
          value={
            typeof limits.use_cap_gfa_m2 === "number" ? formatArea(limits.use_cap_gfa_m2) : "No cap"
          }
          sub="Size cap for this use in the zone"
        />
        <Stat
          label="Maximum coverage"
          value={formatArea(limits.max_coverage_m2)}
          sub={`${formatPercent(limits.max_coverage_pct, limits.max_coverage_pct % 1 ? 1 : 0)} of the plot`}
        />
        <Stat
          label="Minimum open space"
          value={formatArea(limits.min_open_space_m2_at_max_gfa)}
          sub="When built to the maximum floor area"
        />
      </dl>

      <ul className="mt-4 space-y-2.5 border-t border-border pt-3.5 text-xs leading-relaxed">
        <li className="flex items-start gap-2">
          <StatusIcon status={limits.use_permitted ? "pass" : "fail"} className="mt-0.5" />
          <span>
            <span className="font-medium">
              {limits.use_permitted ? "This use is permitted" : "This use is not permitted"}
            </span>
            <span className="block text-muted-foreground">{limits.use_reason}</span>
            {limits.use_cap_reason ? (
              <span className="block text-muted-foreground">{limits.use_cap_reason}</span>
            ) : null}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <StatusIcon status={limits.high_rise_allowed ? "pass" : "info"} className="mt-0.5" />
          <span>
            <span className="font-medium">
              {limits.high_rise_allowed
                ? "A high-rise building is possible here"
                : "A high-rise building is not possible here"}
            </span>
            <span className="block text-muted-foreground">{limits.high_rise_reason}</span>
          </span>
        </li>
      </ul>
    </Section>
  );
}

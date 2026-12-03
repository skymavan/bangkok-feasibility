"use client";

import { Box, Check, Columns2, Link2, LoaderCircle, Map as MapIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type ViewMode, useAppStore } from "@/lib/store";
import { currentShareHash } from "@/lib/use-share-link";

const VIEWS: { id: ViewMode; label: string; icon: typeof MapIcon }[] = [
  { id: "map", label: "Map", icon: MapIcon },
  { id: "split", label: "Split", icon: Columns2 },
  { id: "3d", label: "3D", icon: Box },
];

function isView(value: string): value is ViewMode {
  return value === "map" || value === "split" || value === "3d";
}

type CopyState = "idle" | "copied" | "failed";

/** Copies a link that reopens this study: the plot, its roads and the assumptions. */
function CopyLink() {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    const { origin, pathname, search } = window.location;
    try {
      await navigator.clipboard.writeText(`${origin}${pathname}${search}${currentShareHash()}`);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <Button
      variant="outline"
      size="xs"
      onClick={copy}
      data-testid="copy-link"
      title="Copy a link that reopens this plot, its roads and assumptions"
    >
      {state === "copied" ? <Check aria-hidden /> : <Link2 aria-hidden />}
      <span aria-live="polite">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy it from the address bar"
            : "Copy link"}
      </span>
    </Button>
  );
}

function AnalysisStatus() {
  const status = useAppStore((s) => s.analysisStatus);
  const shareable = useAppStore((s) => s.plot !== null && s.plotIssue === null);
  const drawing = useAppStore((s) => s.drawMode === "drawing");

  if (!shareable) {
    return <span className="text-muted-foreground">{drawing ? "Drawing" : "No plot yet"}</span>;
  }
  return (
    <span className="flex items-center gap-2 text-muted-foreground">
      {/* Fixed-width slot so the bar never shifts while a request is in flight. */}
      <span
        className="flex w-24 items-center justify-end gap-1.5"
        data-testid="calculating"
        aria-live="polite"
      >
        {status === "loading" ? (
          <>
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            Calculating
          </>
        ) : status === "error" ? (
          <span className="text-red-700">Not updated</span>
        ) : null}
      </span>
      <CopyLink />
    </span>
  );
}

export function WorkspaceBar() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);

  return (
    <div className="figures flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border bg-background px-3 text-xs">
      <Tabs
        value={view}
        onValueChange={(value) => {
          if (isView(value)) setView(value);
        }}
      >
        <TabsList aria-label="Workspace view">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="px-3 text-xs" data-testid={`view-${id}`}>
              <Icon className="size-3.5" aria-hidden />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <AnalysisStatus />
    </div>
  );
}

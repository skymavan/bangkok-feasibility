"use client";

import dynamic from "next/dynamic";

import { Panel } from "@/components/panel/panel";
import { WorkspaceBar } from "@/components/workspace/workspace-bar";
import { useEngine } from "@/lib/engine";
import { type ViewMode, useAppStore } from "@/lib/store";
import { useShareLink } from "@/lib/use-share-link";
import { cn } from "@/lib/utils";

function PaneLoading({ label }: { label: string }) {
  return (
    <div className="grid h-full w-full place-items-center bg-muted/60 text-xs text-muted-foreground">
      {label}
    </div>
  );
}

const MapView = dynamic(() => import("@/map/map-view"), {
  ssr: false,
  loading: () => <PaneLoading label="Loading map…" />,
});

const SceneView = dynamic(() => import("@/three/scene-view"), {
  ssr: false,
  loading: () => <PaneLoading label="Loading 3D view…" />,
});

export function AppShell() {
  useEngine();
  useShareLink();
  const view = useAppStore((s) => s.view);

  return (
    <>
      {/* The three-pane layout clips below about 900 px; say so instead. */}
      <div
        role="status"
        className="grid h-dvh place-items-center bg-background px-8 text-center text-foreground min-[900px]:hidden"
      >
        <div className="max-w-sm">
          <p className="text-base font-semibold">This tool needs a screen at least 900 px wide</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            It shows the inputs, a map and a 3D view side by side. Widen the window or open it on
            a laptop. Your plot is kept in the link.
          </p>
        </div>
      </div>
      <Shell view={view} />
    </>
  );
}

function Shell({ view }: { view: ViewMode }) {
  return (
    <div className="hidden h-dvh w-full overflow-hidden bg-background text-foreground min-[900px]:flex">
      <Panel />
      <main className="flex min-w-0 flex-1 flex-col">
        <WorkspaceBar />
        {/* Both views stay mounted; switching only changes the grid. */}
        <div
          className={cn(
            "grid min-h-0 flex-1",
            view === "split" ? "grid-cols-2" : "grid-cols-1",
          )}
        >
          <section
            aria-label="Map"
            className={cn("relative min-h-0 min-w-0", view === "3d" && "hidden")}
          >
            <MapView />
          </section>
          <section
            aria-label="3D view"
            className={cn(
              "relative min-h-0 min-w-0",
              view === "map" && "hidden",
              view === "split" && "border-l border-border",
            )}
          >
            <SceneView />
          </section>
        </div>
      </main>
    </div>
  );
}

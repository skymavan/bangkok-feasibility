"use client";

import { useEffect } from "react";

import { decodeShare, encodeShare, studyOf } from "@/lib/share";
import { useAppStore } from "@/lib/store";

const WRITE_DELAY_MS = 250;

/** The hash for the current study, or "" when there is nothing valid to share. */
export function currentShareHash(): string {
  const state = useAppStore.getState();
  if (!state.plot || state.plotIssue) return "";
  return `#${encodeShare(studyOf({ ...state, plot: state.plot }))}`;
}

/**
 * Keeps the study in the URL hash: loaded once when the app opens, written back
 * (replacing the history entry, never adding one) whenever the inputs settle.
 */
export function useShareLink(): void {
  useEffect(() => {
    const shared = decodeShare(window.location.hash);
    if (shared) useAppStore.getState().hydrate(shared);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const write = () => {
      const state = useAppStore.getState();
      // Mid-drag the outline is not settled; mid-drawing the old plot may yet come back.
      if (state.liveEdit || state.drawMode === "drawing") return;
      const next = currentShareHash();
      if (next === window.location.hash) return;
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", `${pathname}${search}${next}`);
    };
    // A link pasted into the open tab is a same-document navigation: no reload,
    // only this event. (Our own replaceState calls do not fire it.)
    const onHashChange = () => {
      if (window.location.hash === currentShareHash()) return;
      const pasted = decodeShare(window.location.hash);
      if (!pasted) return;
      useAppStore.getState().hydrate(pasted);
      // Next applies our earlier replaceState calls asynchronously and then
      // re-asserts the last URL it was told about. Tell it about this one, or a
      // link pasted just after an edit has its address reverted.
      const { pathname, search, hash } = window.location;
      window.history.replaceState(null, "", `${pathname}${search}${hash}`);
    };
    window.addEventListener("hashchange", onHashChange);

    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (
        state.plot === previous.plot &&
        state.plotIssue === previous.plotIssue &&
        state.frontages === previous.frontages &&
        state.buildingType === previous.buildingType &&
        state.options === previous.options &&
        state.liveEdit === previous.liveEdit &&
        state.drawMode === previous.drawMode
      ) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(write, WRITE_DELAY_MS);
    });
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
}

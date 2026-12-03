import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LatestRequestScheduler } from "@/lib/scheduler";

interface Call {
  request: string;
  signal: AbortSignal;
  resolve: (value: string) => void;
  reject: (error: unknown) => void;
}

function setup() {
  const calls: Call[] = [];
  const results: string[] = [];
  const errors: unknown[] = [];
  const scheduler = new LatestRequestScheduler<string, string>(
    {
      run: (request, signal) =>
        new Promise<string>((resolve, reject) => {
          calls.push({ request, signal, resolve, reject });
        }),
      onResult: (result) => results.push(result),
      onError: (error) => errors.push(error),
    },
    { debounceMs: 120, liveMs: 40 },
  );
  return { calls, results, errors, scheduler };
}

describe("LatestRequestScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("debounces settled submissions and sends only the last", async () => {
    const { calls, scheduler } = setup();
    scheduler.submit("a");
    vi.advanceTimersByTime(100);
    scheduler.submit("b");
    vi.advanceTimersByTime(119);
    expect(calls).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(calls.map((c) => c.request)).toEqual(["b"]);
  });

  it("aborts the request in flight and drops its late answer", async () => {
    const { calls, results, scheduler } = setup();
    scheduler.submit("a");
    vi.advanceTimersByTime(120);
    scheduler.submit("b");
    expect(calls[0].signal.aborted).toBe(true);
    vi.advanceTimersByTime(120);
    calls[0].resolve("stale");
    calls[1].resolve("fresh");
    await vi.runAllTimersAsync();
    expect(results).toEqual(["fresh"]);
  });

  it("lets a live request land, then sends the newest pending one", async () => {
    const { calls, results, scheduler } = setup();
    scheduler.submit("d1", "live");
    vi.advanceTimersByTime(40);
    expect(calls.map((c) => c.request)).toEqual(["d1"]);
    scheduler.submit("d2", "live");
    scheduler.submit("d3", "live");
    expect(calls[0].signal.aborted).toBe(false);
    calls[0].resolve("r1");
    await vi.advanceTimersByTimeAsync(0);
    expect(results).toEqual(["r1"]);
    expect(calls.map((c) => c.request)).toEqual(["d1", "d3"]);
    calls[1].resolve("r3");
    await vi.advanceTimersByTimeAsync(0);
    expect(results).toEqual(["r1", "r3"]);
  });

  it("reports failures and keeps working", async () => {
    const { calls, results, errors, scheduler } = setup();
    scheduler.submit("a");
    vi.advanceTimersByTime(120);
    calls[0].reject(new Error("boom"));
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toHaveLength(1);
    scheduler.submit("b");
    vi.advanceTimersByTime(120);
    calls[1].resolve("ok");
    await vi.advanceTimersByTimeAsync(0);
    expect(results).toEqual(["ok"]);
  });

  it("cancel drops pending work and the request in flight", async () => {
    const { calls, results, scheduler } = setup();
    scheduler.submit("a");
    vi.advanceTimersByTime(120);
    scheduler.submit("b");
    scheduler.cancel();
    vi.advanceTimersByTime(500);
    calls[0].resolve("late");
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(1);
    expect(results).toEqual([]);
    expect(scheduler.busy).toBe(false);
  });
});

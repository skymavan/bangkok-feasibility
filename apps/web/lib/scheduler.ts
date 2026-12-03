/**
 * Runs "latest wins" requests.
 *
 * - `settled` submissions are debounced; a request already in flight is
 *   aborted because its answer is no longer wanted.
 * - `live` submissions (a corner being dragged, a slider moving) never abort:
 *   the request in flight is allowed to land so the screen keeps updating,
 *   and the newest pending request is sent as soon as it returns.
 *
 * A response is delivered only if it belongs to the newest request sent.
 */
export type SubmitMode = "settled" | "live";

export interface SchedulerHandlers<Req, Res> {
  run: (request: Req, signal: AbortSignal) => Promise<Res>;
  onStart?: (request: Req) => void;
  onResult: (result: Res, request: Req) => void;
  onError: (error: unknown, request: Req) => void;
  /** Nothing in flight and nothing pending. */
  onIdle?: () => void;
}

export interface SchedulerTiming {
  debounceMs: number;
  liveMs: number;
}

export class LatestRequestScheduler<Req, Res> {
  private pending: { request: Req } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight: { id: number; controller: AbortController } | null = null;
  private seq = 0;
  private disposed = false;

  constructor(
    private readonly handlers: SchedulerHandlers<Req, Res>,
    private readonly timing: SchedulerTiming = { debounceMs: 120, liveMs: 40 },
  ) {}

  get busy(): boolean {
    return this.inflight !== null || this.pending !== null;
  }

  submit(request: Req, mode: SubmitMode = "settled"): void {
    if (this.disposed) return;
    this.pending = { request };
    if (mode === "settled") {
      this.abortInflight();
      this.arm(this.timing.debounceMs);
      return;
    }
    if (this.inflight) return; // flushed when the in-flight request returns
    if (this.timer === null) this.arm(this.timing.liveMs);
  }

  /** Drops everything: pending work and the request in flight. */
  cancel(): void {
    this.pending = null;
    this.clearTimer();
    this.abortInflight();
  }

  dispose(): void {
    this.cancel();
    this.disposed = true;
  }

  private abortInflight(): void {
    if (!this.inflight) return;
    const { controller } = this.inflight;
    this.inflight = null;
    controller.abort();
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private arm(ms: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, ms);
  }

  private flush(): void {
    if (this.disposed || !this.pending || this.inflight) return;
    const { request } = this.pending;
    this.pending = null;
    const id = ++this.seq;
    const controller = new AbortController();
    this.inflight = { id, controller };
    this.handlers.onStart?.(request);
    const settle = (deliver: () => void) => {
      if (this.inflight?.id !== id) return; // superseded or cancelled
      this.inflight = null;
      deliver();
      if (this.pending) {
        if (this.timer === null) this.arm(0);
      } else {
        this.handlers.onIdle?.();
      }
    };
    this.handlers.run(request, controller.signal).then(
      (result) => settle(() => this.handlers.onResult(result, request)),
      (error: unknown) => settle(() => this.handlers.onError(error, request)),
    );
  }
}

import type { paths } from "./schema";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export type ApiErrorKind = "network" | "http" | "validation" | "parse";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;

  constructor(kind: ApiErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "AbortError"
  );
}

type JsonOf<T> = T extends { content: { "application/json": infer R } } ? R : never;

type GetOp<P extends keyof paths> = paths[P] extends { get: infer Op } ? Op : never;
type PostOp<P extends keyof paths> = paths[P] extends { post: infer Op } ? Op : never;

type PathsWith<M extends "get" | "post"> = {
  [P in keyof paths]: paths[P] extends { [K in M]: { responses: unknown } } ? P : never;
}[keyof paths];

export type GetPath = PathsWith<"get">;
export type PostPath = PathsWith<"post">;

export type GetQuery<P extends GetPath> =
  GetOp<P> extends { parameters: { query: infer Q } }
    ? Q
    : GetOp<P> extends { parameters: { query?: infer Q } }
      ? Q | undefined
      : undefined;
export type GetResponse<P extends GetPath> =
  GetOp<P> extends { responses: { 200: infer R } } ? JsonOf<R> : never;
export type PostBody<P extends PostPath> =
  PostOp<P> extends { requestBody: infer B } ? JsonOf<B> : never;
export type PostResponse<P extends PostPath> =
  PostOp<P> extends { responses: { 200: infer R } } ? JsonOf<R> : never;

type QueryValue = string | number | boolean | null | undefined;

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${API_BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined) continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

interface ValidationDetail {
  loc?: (string | number)[];
  msg?: string;
}

/** Turns a FastAPI 422 body into one readable sentence. */
export function describeValidation(body: unknown): string {
  if (typeof body !== "object" || body === null || !("detail" in body)) {
    return "The server rejected the request.";
  }
  const detail = (body as { detail: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (!Array.isArray(detail)) return "The server rejected the request.";
  const parts = (detail as ValidationDetail[]).slice(0, 3).map((d) => {
    const where = (d.loc ?? []).filter((p) => p !== "body" && p !== "query").join(".");
    return where ? `${where}: ${d.msg ?? "invalid"}` : (d.msg ?? "invalid");
  });
  return parts.length ? parts.join("; ") : "The server rejected the request.";
}

async function request<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError("network", "The analysis service cannot be reached.");
  }
  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.status === 422) {
      throw new ApiError("validation", describeValidation(body), 422);
    }
    throw new ApiError(
      "http",
      `The analysis service returned an error (HTTP ${response.status}).`,
      response.status,
    );
  }
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError("parse", "The analysis service sent an unreadable reply.", response.status);
  }
}

export function apiGet<P extends GetPath>(
  path: P,
  query: GetQuery<P>,
  signal?: AbortSignal,
): Promise<GetResponse<P>> {
  return request<GetResponse<P>>(
    buildUrl(path, query as Record<string, QueryValue> | undefined),
    { method: "GET", signal, headers: { accept: "application/json" } },
  );
}

export function apiPost<P extends PostPath>(
  path: P,
  body: PostBody<P>,
  signal?: AbortSignal,
): Promise<PostResponse<P>> {
  return request<PostResponse<P>>(buildUrl(path), {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
}

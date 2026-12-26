import type {
  AskReply,
  BillDetail,
  CallView,
  LabResult,
  LabSettings,
  Ledger,
  Method,
  Mode,
  State,
  Unchanged,
  Warning,
} from "./types";

// Set at build time; next.config.ts refuses a production build without it.
const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** True for a session the service no longer holds. A wrong bill or trip id is not this. */
export const sessionEnded = (e: unknown) => e instanceof ApiError && e.code === "session";

async function call<T>(path: string, init: RequestInit = {}, timeout = 15_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new ApiError(0, "network", "The service could not be reached.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, json?.error ?? "error", json?.message ?? "The service did not answer.");
  }
  return json as T;
}

const post = <T>(path: string, body: unknown = {}, timeout?: number) =>
  call<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, timeout);

const s = (sid: string) => `/api/s/${encodeURIComponent(sid)}`;
const id = encodeURIComponent;

export const api = {
  createSession: (mode: Mode) => post<{ sid: string; state: State }>("/api/sessions", { mode }, 30_000),
  poll: (sid: string, since: number) => call<State | Unchanged>(`${s(sid)}?since=${since}`),
  tick: (sid: string, hours: number) => post<State>(`${s(sid)}/tick`, { hours }),
  plan: (sid: string) => post<State>(`${s(sid)}/plan`, {}, 30_000),
  approve: (sid: string, tripId: string) => post<State>(`${s(sid)}/plan/${id(tripId)}/approve`),
  approveMany: (sid: string, tripIds: string[]) => post<State>(`${s(sid)}/plan/approve`, { tripIds }),
  bill: (sid: string, billId: string) => call<BillDetail>(`${s(sid)}/bills/${id(billId)}`),
  decide: (sid: string, billId: string, action: "clear" | "hold", note: string) =>
    post<State>(`${s(sid)}/bills/${id(billId)}/decide`, { action, note }),
  missed: (sid: string, billId: string) => post<State>(`${s(sid)}/bills/${id(billId)}/missed`),
  startCall: (sid: string, billId: string) => post<{ callId: string; url: string }>(`${s(sid)}/calls`, { billId }),
  callStep: (sid: string, callId: string) => call<CallView>(`${s(sid)}/calls/${id(callId)}`),
  say: (sid: string, callId: string, reply: { audio: Blob } | { key: string }) => {
    const path = `${s(sid)}/calls/${id(callId)}/say`;
    if ("key" in reply) return post<CallView>(path, reply);
    const form = new FormData();
    form.append("audio", reply.audio, "reply.wav");
    return call<CallView>(path, { method: "POST", body: form }, 30_000);
  },
  warn: (sid: string, window: Warning) => post<State>(`${s(sid)}/warnings`, window, 30_000),
  clearWarnings: (sid: string) => call<State>(`${s(sid)}/warnings`, { method: "DELETE" }, 30_000),
  wellPower: (sid: string, wellId: string, on: boolean) => post<State>(`${s(sid)}/wells/${id(wellId)}/power`, { on }, 30_000),
  ledger: (sid: string) => call<Ledger>(`${s(sid)}/ledger`),
  tamper: (sid: string, index: number) => post<Ledger>(`${s(sid)}/ledger/tamper`, { index }),
  ask: (sid: string, question: { audio: Blob } | { text: string }) => {
    const path = `${s(sid)}/ask`;
    if ("text" in question) return post<AskReply>(path, question, 45_000);
    const form = new FormData();
    form.append("audio", question.audio, "question.wav");
    return call<AskReply>(path, { method: "POST", body: form }, 45_000);
  },
  lab: (settings: LabSettings) => post<LabResult>("/api/lab", settings, 30_000),
  roads: () => call<GeoJSON.FeatureCollection>("/api/roads", {}, 30_000),
  method: () => call<Method>("/api/method", {}, 30_000),
};

import type {
  ConsoleState,
  EventKind,
  Scenario,
  SimRun,
  Source,
  VillageForecast,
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

/** Each road is sent once, under a key. Trips get their line back here. */
export function whole<T extends State | Unchanged>(reply: T): T {
  if ("changed" in reply || !("paths" in reply)) return reply;
  const s = reply as unknown as ConsoleState;
  for (const t of s.planned) if (t.path) t.route.path = s.paths[t.path];
  return reply;
}

const post = <T>(path: string, body: unknown = {}, timeout?: number) =>
  call<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, timeout);

const change = (path: string, body: unknown = {}, timeout?: number) => post<State>(path, body, timeout).then(whole);
const s = (sid: string) => `/api/s/${encodeURIComponent(sid)}`;
const id = encodeURIComponent;

export const api = {
  createSession: (mode: Mode) => post<{ sid: string; state: State }>("/api/sessions", { mode, console: true }, 30_000).then((r) => ({ ...r, state: whole(r.state) })),
  poll: (sid: string, since: number) => call<State | Unchanged>(`${s(sid)}?since=${since}`).then(whole),
  tick: (sid: string, hours: number) => change(`${s(sid)}/tick`, { hours }),
  plan: (sid: string) => change(`${s(sid)}/plan`, {}, 30_000),
  approve: (sid: string, tripId: string) => change(`${s(sid)}/plan/${id(tripId)}/approve`),
  approveMany: (sid: string, tripIds: string[]) => change(`${s(sid)}/plan/approve`, { tripIds }),
  bill: (sid: string, billId: string) => call<BillDetail>(`${s(sid)}/bills/${id(billId)}`),
  decide: (sid: string, billId: string, action: "clear" | "hold", note: string) =>
    change(`${s(sid)}/bills/${id(billId)}/decide`, { action, note }),
  missed: (sid: string, billId: string) => change(`${s(sid)}/bills/${id(billId)}/missed`),
  startCall: (sid: string, billId: string) => post<{ callId: string; url: string }>(`${s(sid)}/calls`, { billId }),
  callStep: (sid: string, callId: string) => call<CallView>(`${s(sid)}/calls/${id(callId)}`),
  say: (sid: string, callId: string, reply: { audio: Blob } | { key: string }) => {
    const path = `${s(sid)}/calls/${id(callId)}/say`;
    if ("key" in reply) return post<CallView>(path, reply);
    const form = new FormData();
    form.append("audio", reply.audio, "reply.wav");
    return call<CallView>(path, { method: "POST", body: form }, 30_000);
  },
  warn: (sid: string, window: Warning) => change(`${s(sid)}/warnings`, window, 30_000),
  clearWarnings: (sid: string) => call<State>(`${s(sid)}/warnings`, { method: "DELETE" }, 30_000).then(whole),
  wellPower: (sid: string, wellId: string, on: boolean) => change(`${s(sid)}/wells/${id(wellId)}/power`, { on }, 30_000),
  ledger: (sid: string) => call<Ledger>(`${s(sid)}/ledger`),
  tamper: (sid: string, index: number) => post<Ledger>(`${s(sid)}/ledger/tamper`, { index }),
  ask: (sid: string, question: { audio: Blob } | { text: string }) => {
    const path = `${s(sid)}/ask`;
    if ("text" in question) return post<AskReply>(path, question, 45_000);
    const form = new FormData();
    form.append("audio", question.audio, "question.wav");
    return call<AskReply>(path, { method: "POST", body: form }, 45_000);
  },
  approvePlan: (sid: string, version: number) => change(`${s(sid)}/plans/${version}/approve`),
  replanAll: (sid: string) => change(`${s(sid)}/plans/generate`, {}, 30_000),
  recommend: (sid: string, recId: string, action: "approve" | "reject", note = "") =>
    change(`${s(sid)}/recommendations/${id(recId)}`, { action, note }, 30_000),
  observe: (sid: string, reading: { village_id: string; source: Source; share: number }) =>
    change(`${s(sid)}/observations`, reading),
  report: (sid: string, event: { kind: EventKind; target: string; value?: number; hours?: number }) =>
    change(`${s(sid)}/operations/events`, event, 30_000),
  resolve: (sid: string, eventId: string) => change(`${s(sid)}/operations/events/${id(eventId)}/resolve`, {}, 30_000),
  forecast: (sid: string, villageId: string) => call<VillageForecast>(`${s(sid)}/villages/${id(villageId)}/forecast`),
  forecasts: (sid: string) => call<{ version: number; villages: VillageForecast[] }>(`${s(sid)}/forecasts`),
  simulate: (sid: string, scenario: Scenario) => post<{ runId: string }>(`${s(sid)}/simulations`, scenario, 30_000),
  simulation: (sid: string, runId: string) => call<SimRun>(`${s(sid)}/simulations/${id(runId)}`),
  lab: (settings: LabSettings) => post<LabResult>("/api/lab", settings, 30_000),
  roads: () => call<GeoJSON.FeatureCollection>("/api/roads", {}, 30_000),
  health: () => call<{ ok: boolean }>("/api/health", {}, 30_000),
  method: () => call<Method>("/api/method", {}, 30_000),
};

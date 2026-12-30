// The shapes the service sends: backend/app/api/routes.py, desk.py and engine/world.py.
// Every `*_h` is hours from 00:00 of `day0`.

export type Verdict = "pay" | "hold" | "call";
export type BillStatus = "cleared" | "held" | "waiting";
export type Mode = "storm" | "live";
export type LatLon = [number, number];

export interface Village {
  id: string;
  name: string;
  name_hi: string;
  lat: number;
  lon: number;
  people: number;
  animals: number;
  capacity_l: number;
  level_l: number;
  level_sd: number;
  contacts: string[];
  local_share: number; // share of demand met by pipes and local sources, simulated
  hours_left: number;
  p_dry_48h: number;
  asked_h_ago: number | null;
}

export interface Well {
  id: string;
  name: string;
  lat: number;
  lon: number;
  safe_l_day: number;
  pumped_l: number;
  planned_l: number;
  power: boolean;
}

export interface Tanker {
  id: string;
  reg: string;
  litres: number;
  vehicle_class: string;
}

export interface Route {
  minutes: number;
  km: number;
  max_risk: number;
  path: LatLon[];
}

export interface PlannedTrip {
  id: string;
  well_id: string;
  village_id: string;
  tanker_id: string;
  depart_h: number;
  arrive_h: number;
  litres: number;
  route: Route;
  reason: string;
  approved: boolean;
  flag: string | null;
  first_depart_h?: number; // where the trip stood when it was first planned
  late_min?: number;
  path?: string;
}

/** A village the plan could not serve yet, with why. */
export interface Waiting {
  village_id: string;
  well_id: string | null;
  litres: number;
  reason: string;
}

export interface Answer {
  arrived: "yes" | "no" | "unsure";
  fill: "full" | "half" | "little" | "unknown";
  clean: "yes" | "no" | "unknown";
  confidence: number;
  transcript: string;
  contact: string;
}

export interface Bill {
  id: string;
  reg: string;
  vehicle_class: string;
  well_id: string;
  village_id: string;
  village_name: string;
  well_name: string;
  start_h: number;
  end_h: number;
  litres: number;
  rupees: number;
  answers: Answer[];
  missed_calls: number;
  status: BillStatus;
  verdict: Verdict;
  why: string;
  decision: "clear" | "hold" | null;
  note: string;
  another_call: boolean;
}

export interface Check {
  code: string;
  label: string;
  result: "pass" | "fail" | "unknown";
  detail: string;
}

export interface CallLine {
  who: "system" | "resident";
  hi: string;
  en: string;
}

export interface CallRecord {
  callId: string | null;
  contact: string;
  at_h: number;
  answer: Answer;
  lines: CallLine[];
}

export interface BillDetail {
  bill: Bill;
  checks: Check[];
  verdict: Verdict;
  why: string;
  status: BillStatus;
  route: Route | null;
  calls: CallRecord[];
  missed_calls: number;
  next_contact: string | null;
  another_call: boolean;
}

export interface Warning {
  from_h: number;
  to_h: number;
}

export interface State {
  version: number;
  now: string; // local time, "2026-05-29T17:00"
  now_h: number;
  day0: string;
  mode: Mode;
  notice: string;
  villages: Village[];
  wells: Well[];
  tankers: Tanker[];
  planned: PlannedTrip[];
  waiting: Waiting[];
  bills: Bill[];
  warnings: Warning[];
  risk_by_hour: number[]; // 48 values from the hour that `now_h` falls in
  gust_by_hour: number[]; // km/h
  wind_dir_by_hour: (number | null)[]; // where the wind comes from
  storm: { level: number; chance: number } | null;
  totals: { villages_dry_48h: number; litres_planned: number; bills_held: number; rupees_held: number };
}

export interface Summary {
  hours_to_reserve: number | null;
  safe_from_h: number | null;
  low_share_24h: number;
  p_reserve_24h: number;
  p_dry_48h: number;
  unmet_72h_l: number;
  lowest_l: number;
  lowest_h: number;
}

export type Source = "sensor" | "field" | "resident" | "delivery";
export type Level = "L1" | "L2" | "L3";

export interface VillageOps extends Summary {
  risk: number;
  reserve_l: number;
  use_l_day: number;
  learned: number;
  surge: number;
  p: number[]; // chance below reserve every 3 hours, with approved trips only
  p_plan: number[]; // the same with every open trip
  last: { source: Source; at_h: number; sd_l: number };
}

export interface Recommendation {
  id: string;
  kind: "dispatch" | "replan" | "ask" | "payment" | "check";
  level: Level;
  village_id: string | null;
  bill_id?: string;
  title: string;
  trigger: string;
  action: string;
  trip_ids: string[];
  litres: number;
  impact: {
    label: string;
    before: number | null;
    after: number | null;
    unmet_before_l?: number;
    unmet_after_l?: number;
    below_before?: number;
    below_after?: number;
    litres?: number;
    rupees?: number;
  };
  constraints: { name: string; ok: boolean; detail: string }[];
  uncertainty: string;
  alternatives: { option: string; effect: string }[];
  owner: string;
  score: number;
  by_h: number | null;
  state_version: number;
}

export type EventKind =
  | "tanker_breakdown"
  | "road_closed"
  | "well_drop"
  | "demand_rise"
  | "delay"
  | "conflict"
  | "storm_warning"
  | "power_cut";

export interface OpsEvent {
  id: string;
  kind: EventKind;
  target: string;
  title: string;
  detail: string;
  severity: "minor" | "major";
  by: string;
  at_h: number;
  status: "open" | "handled" | "closed";
  outcome: string;
  affected: string[];
}

export interface Leg {
  trip_id: string;
  tanker_id: string;
  well_id: string;
  well: string;
  depart_h: number;
  arrive_h: number;
  litres: number;
}

export interface Change {
  kind: string;
  village_id: string;
  village: string;
  before: Leg | null;
  after: Leg | null;
  why: string;
  approved: boolean;
}

export interface Proposal {
  id: string;
  version: number;
  cause: string;
  scope: "affected" | "open";
  changes: Change[];
  kept: number;
  before: { unmet_72h_l: number; below_72h: number };
  after: { unmet_72h_l: number; below_72h: number };
  villages: string[];
  broken: { trip_id: string; why: string }[];
  short: Short[];
  events: string[];
}

export interface Short {
  village_id: string;
  village?: string;
  litres: number;
  by_day: number;
  code: "road" | "well" | "time" | "fleet";
  reason: string;
}

export interface PlanVersion {
  version: number;
  at_h: number;
  why: string;
  by: string;
  scope: string;
  trips: number;
  litres: number;
  villages: number;
  changed: number;
  short: Short[];
}

export interface Reading {
  id: string;
  village_id: string;
  source: Source;
  method: string;
  share: number;
  level_l: number;
  sd_l: number;
  at_h: number;
  confidence: number;
  expected_share: number;
  error: number;
  used: boolean;
  simulated: boolean;
}

export interface DoneTrip {
  id: string;
  tanker_id: string;
  village_id: string;
  well_id: string;
  planned_h: number;
  depart_h: number;
  arrive_h: number;
  start_h: number;
  back_h: number;
  litres: number;
  late_min: number;
}

export interface Decision {
  action: "approved" | "rejected" | "shifted";
  what: string;
  note: string;
  by: string;
  level: Level;
  at_h: number;
}

export interface Outcomes {
  funnel: { step: string; n: number }[];
  checks: Record<string, Record<string, "pass" | "fail" | "unknown">>;
  status: Record<BillStatus, number>;
  rupees: Record<BillStatus, number>;
  trips: { done: number; lost: number; on_time: number; mean_late_min: number | null; rows: DoneTrip[] };
  errors: {
    rows: { village_id: string; at_h: number; source: Source; error: number; simulated: boolean }[];
    mean_abs: number | null;
    by_source: Partial<Record<Source, { n: number; mean_abs: number }>>;
  };
  tankers: { id: string; hours: number; open_h: number; trips: number }[];
  learned: { village_id: string; factor: number }[];
  decisions: { approved: number; rejected: number; overrides: number; automatic: number; log: Decision[] };
}

export type TripStatus = "proposed" | "approved" | "filling" | "on the way" | "delivered" | "back";

/** The operations layer of the console: backend/app/engine/ops.py, view(). */
export interface OpsView {
  plan: {
    version: number;
    wells: { well_id: string; day: number; used_l: number; limit_l: number }[];
    tanker_minutes: number;
    tanker_minutes_open: number;
    short: Short[];
    history: PlanVersion[];
  };
  status: Record<string, TripStatus>;
  recs: Recommendation[];
  policy: { level: Level; name: string; rule: string; covers: string }[];
  events: OpsEvent[];
  proposal: Proposal | null;
  villages: Record<string, VillageOps>;
  curve: { step_h: number; approved: number[]; planned: number[] };
  unmet_72h_l: { approved: number; planned: number };
  readings: Reading[];
  outcomes: Outcomes;
  down: Record<string, [number, number][]>;
  well_left: Record<string, number>;
}

/** State of a session opened with the console on. */
export type ConsoleState = State & { ops: OpsView; paths: Record<string, LatLon[]> };

export type ForecastPath = Summary & { step_h: number; level: number[]; low: number[]; high: number[]; p_low: number[] };

export interface VillageForecast {
  village_id: string;
  name: string;
  now_h: number;
  capacity_l: number;
  reserve_l: number;
  approved: ForecastPath;
  planned: ForecastPath;
  demand: { part: "people" | "animals" | "heat" | "local" | "event" | "learned"; litres: number }[];
  learned: number;
  learned_sd: number;
  surge: number;
  readings: Reading[];
  arrivals: { trip_id: string; arrive_h: number; litres: number; approved: boolean }[];
}

export interface Scenario {
  well_id: string | null;
  well_left: number;
  tankers_out: number;
  closed_village: string | null;
  surge: number;
}

export type PlanName = "current" | "replanned" | "rota" | "harsh";
export type SimMetric =
  | "below_reserve"
  | "unmet_l"
  | "restore_h"
  | "utilisation"
  | "travel_h"
  | "limit_breaks"
  | "rupees_per_l";

export interface SimRun {
  id: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  state_version: number;
  setting: Scenario;
  result: null | {
    said: string[];
    seeds: number;
    hours: number;
    step_h: number;
    stopped: number;
    changed: number;
    short: Short[];
    plans: Record<
      PlanName,
      {
        trips: number;
        metrics: Record<SimMetric, { mean: number; p10: number; p90: number }>;
        below_by_hour: number[];
        seeds: number[];
      }
    >;
  };
}

export type Unchanged = { version: number; changed: false };

/** One step of the village call. `heard` and `keypad` steer the phone page. */
export interface CallView {
  callId: string;
  village: string;
  step: "arrived" | "fill" | "clean" | "confirm" | "end";
  line_hi: string;
  line_en: string;
  audio: string;
  done: boolean;
  keypad: boolean;
  answer: Answer | null;
  heard?: string;
}

export interface LedgerEntry {
  prev: string;
  kind: string;
  body: Record<string, unknown>;
  hash: string;
}

export interface Ledger {
  entries: LedgerEntry[];
  first_break: number | null;
}

export interface Scores {
  ap: number;
  recall_at_p50: number;
  brier: number;
  ap_ci: [number, number];
  brier_ci: [number, number];
}

export interface DustDirection {
  test_days: number;
  test_dust_days: number;
  train_dust_days: number;
  model: Scores;
  month: Scores;
  gust: Scores;
  gust_threshold_kmh: number;
  gust_rule_precision: number;
  gust_rule_recall: number;
}

type Spread = { mean: number; p5: number; p95: number };

export type Arm = "rota" | "storm_rota" | "jal_sakshi";

export interface Metrics {
  village_days_dry: number;
  litres_per_tanker_hour: number;
  rupees_paid_undelivered: number;
  litres_over_limit: number;
  rupees_held_honest: number;
}

export interface LabSettings {
  heat: number;
  tankers: number;
  storm_days: number;
  false_rate: number;
  seed: number;
}

export interface LabDay {
  day: number;
  storm: boolean;
  villages: { id: string; level: number; dry: boolean }[];
}

export interface LabResult {
  settings: LabSettings & { days: number };
  storm_days_at: number[];
  arms: Record<Arm, { metrics: Metrics; days: LabDay[] }>;
}

export interface AskReply {
  question: string;
  answer: string;
  audio: string | null;
  facts: { label: string; value: unknown }[];
}

export interface Stage {
  recall: number;
  recall_held: number;
  false_hold_share: number;
}

export interface Method {
  assumptions: { name: string; value: unknown; unit: string; basis: string }[];
  results: {
    dust?: {
      directions: Record<string, DustDirection>;
      ships: string;
      date: string;
      resamples: number;
      target: string;
    };
    headline?: {
      date: string;
      seeds: number[];
      village_days_out_of: number;
      village_days_dry: Record<Arm | "planner_no_calls", Spread>;
      recall_by_stage: Record<"paper" | "road_and_time" | "well_meter" | "village_call", Stage>;
      honest_held: { planted_trips: Record<string, number>; lab_share: Spread };
      engineer_bills_per_day: Spread;
      note: string;
    };
    forecast?: { inside_band: number; band: number; by_hour: { hour: number; mean_error_share: number; inside_band: number }[] };
    timing?: Record<string, number>;
    lab?: {
      cases: {
        realistic: Record<Arm, Record<keyof Metrics, Spread>>;
        /** The same allocation solved in whole numbers, for comparison. */
        first_planner?: Record<"jal_sakshi" | "planner_no_calls", Record<keyof Metrics, Spread>>;
        exact_allocator: Record<"jal_sakshi" | "planner_no_calls", Record<keyof Metrics, Spread>>;
      };
    };
  };
}

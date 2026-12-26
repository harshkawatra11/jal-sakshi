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
    lab?: {
      cases: {
        realistic: Record<Arm, Record<keyof Metrics, Spread>>;
        /** The whole-number planner the live service runs. */
        exact_allocator: Record<"jal_sakshi" | "planner_no_calls", Record<keyof Metrics, Spread>>;
      };
    };
  };
}

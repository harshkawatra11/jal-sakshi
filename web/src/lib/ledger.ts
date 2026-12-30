import { names, when } from "./ops";
import { litres, rupees } from "./status";
import type { ConsoleState, LedgerEntry } from "./types";

/** One ledger entry in plain words. */
export function describe(e: LedgerEntry, state: ConsoleState): string {
  const b = e.body as Record<string, string | number>;
  const n = names(state);
  if (e.kind === "bill")
    return `Bill ${b.id} filed, ${n.well(String(b.well_id))} to ${n.village(String(b.village_id))}, ${litres(Number(b.litres))}, ${rupees(Number(b.rupees))}`;
  if (e.kind === "call") {
    const came = { yes: "water came", no: "no tanker came", unsure: "not sure" }[String(b.arrived)] ?? String(b.arrived);
    return `Call on bill ${b.bill}. ${b.contact} said: ${came}`;
  }
  if (e.kind === "missed") return `Call on bill ${b.bill} to ${b.contact} was not answered`;
  if (e.kind === "decide") return `Engineer chose to ${b.action === "clear" ? "clear" : "hold"} bill ${b.bill}${b.note ? `. ${b.note}` : ""}`;
  if (e.kind === "reading") return `Reading at ${n.village(String(b.village_id))}: ${Math.round(100 * Number(b.share))}% full`;
  if (e.kind === "event") return `Event ${b.id}, ${String(b.kind).replaceAll("_", " ")}, ${when(state, Number(b.at_h))}`;
  if (e.kind === "decision") return `${b.what}, ${b.action} by the ${b.by}`;
  if (e.kind === "plan") return `Plan${b.version ? ` ${b.version}` : ""} made, ${(e.body.trips as string[]).length} trips${b.why ? `. ${b.why}` : ""}`;
  if (e.kind === "approve") return `Trip ${b.trip} approved, ${n.well(String(b.well))} to ${n.village(String(b.village))}`;
  if (e.kind === "verdict") {
    const word = { pay: "cleared", hold: "held", call: "waits for the village" }[String(b.verdict)] ?? b.verdict;
    return `Bill ${b.bill} ${word}. ${b.why}`;
  }
  if (e.kind === "warning") return b.cleared ? "Storm warnings cleared" : `Storm warning, ${when(state, Number(b.from_h))} to ${when(state, Number(b.to_h))}`;
  if (e.kind === "power") return `${n.well(String(b.well))}: power ${b.on ? "back" : "gone"}`;
  if (e.kind === "lost") return `Trip ${b.trip} lost. ${b.why}`;
  return `${e.kind}: ${Object.values(e.body).map(String).join(", ")}`;
}

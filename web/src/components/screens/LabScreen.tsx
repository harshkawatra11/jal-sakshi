"use client";

import { useState } from "react";
import { FourteenDays } from "./FourteenDays";
import { Disruption } from "./Disruption";

export type LabView = "disruption" | "weeks";

export function LabScreen() {
  const [view, setView] = useState<LabView>("disruption");
  return view === "disruption" ? <Disruption onView={setView} /> : <FourteenDays onView={setView} />;
}

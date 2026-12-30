"use client";

import dynamic from "next/dynamic";
import { useConsole } from "@/components/shell/Session";
import { loadMap } from "@/lib/warm";
import type { Proposal } from "@/lib/types";

const MapView = dynamic(loadMap, {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-body text-ink-500">Drawing the map</div>,
});

export function DistrictMapView({ hour = null, onlyApproved = false, plain = false, proposal = null }: { hour?: number | null; onlyApproved?: boolean; plain?: boolean; proposal?: Proposal | null }) {
  const { state, village, pickVillage, trip, pickTrip } = useConsole();
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden border-t border-line last:rounded-b-[9px]">
      <MapView
        state={state}
        selectedVillage={village}
        selectedTrip={trip}
        previewHour={hour}
        onlyApproved={onlyApproved}
        plain={plain}
        proposal={proposal}
        onVillage={(id) => {
          pickTrip(null);
          pickVillage(id);
        }}
      />
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import { useConsole } from "@/components/shell/Session";

const MapView = dynamic(() => import("@/components/map/MapView"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-ink-500">Drawing the map</div>,
});

export function DistrictMapView({ hour = null, onlyApproved = false, plain = false }: { hour?: number | null; onlyApproved?: boolean; plain?: boolean }) {
  const { state, village, pickVillage, trip, pickTrip } = useConsole();
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-b-md">
      <MapView
        state={state}
        selectedVillage={village}
        selectedTrip={trip}
        claimed={null}
        previewHour={hour}
        onlyApproved={onlyApproved}
        plain={plain}
        onVillage={(id) => {
          pickTrip(null);
          pickVillage(id);
        }}
      />
    </div>
  );
}

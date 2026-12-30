import { Segments } from "@/components/ui/Panel";
import type { LabView } from "./LabScreen";

const VIEWS = [
  ["disruption", "72 hours"],
  ["weeks", "14 days"],
] as const;

export const LabTabs = ({ value, onChange }: { value: LabView; onChange: (v: LabView) => void }) => (
  <Segments wide label="Length of the test" value={value} options={VIEWS} onChange={onChange} />
);

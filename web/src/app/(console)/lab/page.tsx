import type { Metadata } from "next";
import { LabScreen } from "@/components/screens/LabScreen";

export const metadata: Metadata = { title: "Scenario lab, JAL SAKSHI" };

export default function Page() {
  return <LabScreen />;
}

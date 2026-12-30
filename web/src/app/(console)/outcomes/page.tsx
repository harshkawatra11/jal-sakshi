import type { Metadata } from "next";
import { OutcomesScreen } from "@/components/screens/OutcomesScreen";

export const metadata: Metadata = { title: "Outcomes and audit, JAL SAKSHI" };

export default function Page() {
  return <OutcomesScreen />;
}

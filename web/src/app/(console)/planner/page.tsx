import type { Metadata } from "next";
import { Planner } from "@/components/screens/Planner";

export const metadata: Metadata = { title: "Operations planner, JAL SAKSHI" };

export default function Page() {
  return <Planner />;
}

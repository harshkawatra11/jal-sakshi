import type { Metadata } from "next";
import { Overview } from "@/components/screens/Overview";

export const metadata: Metadata = { title: "District overview, JAL SAKSHI" };

export default function Page() {
  return <Overview />;
}

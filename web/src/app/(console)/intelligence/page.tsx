import type { Metadata } from "next";
import { Intelligence } from "@/components/screens/Intelligence";

export const metadata: Metadata = { title: "Resource intelligence, JAL SAKSHI" };

export default function Page() {
  return <Intelligence />;
}

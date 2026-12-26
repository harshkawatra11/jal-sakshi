import type { Metadata } from "next";
import { StormPage } from "@/components/pages/StormPage";

export const metadata: Metadata = { title: "The dust storm test, JAL SAKSHI" };

export default function Page() {
  return <StormPage />;
}

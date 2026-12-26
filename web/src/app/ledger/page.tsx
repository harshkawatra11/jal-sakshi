import type { Metadata } from "next";
import { LedgerPage } from "@/components/pages/LedgerPage";

export const metadata: Metadata = { title: "The ledger, JAL SAKSHI" };

export default function Page() {
  return <LedgerPage />;
}

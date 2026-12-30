import type { Metadata } from "next";
import { Live } from "@/components/screens/Live";

export const metadata: Metadata = { title: "Live operations, JAL SAKSHI" };

export default function Page() {
  return <Live />;
}

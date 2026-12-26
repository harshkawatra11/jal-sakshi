import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Incoming, PhoneCall } from "@/components/call/PhoneCall";

export const metadata: Metadata = { title: "Village call, JAL SAKSHI" };
export const viewport: Viewport = { themeColor: "#141e3c" };

export default function Page() {
  return (
    <Suspense fallback={<Incoming />}>
      <PhoneCall />
    </Suspense>
  );
}

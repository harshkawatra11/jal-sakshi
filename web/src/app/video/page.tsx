import type { Metadata } from "next";
import { DocPage } from "@/components/DocPage";
import { Film } from "@/components/pages/Film";

export const metadata: Metadata = {
  title: "Demo video, JAL SAKSHI",
  description: "A three minute film of the console and the village call.",
};

export default function Page() {
  return (
    <DocPage>
      <Film />
    </DocPage>
  );
}

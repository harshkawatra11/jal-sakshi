import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, Title } from "@/components/DocPage";

export const metadata: Metadata = {
  title: "Demo video, JAL SAKSHI",
  description: "A three minute film of the control room and the village call.",
};

export default function Page() {
  return (
    <DocPage>
      <Title sub="Just under three minutes, with English captions in the picture. The fleet, the bills and the false trips on screen are simulated.">
        Demo video
      </Title>
      <video
        controls
        playsInline
        preload="metadata"
        poster="/video-poster.jpg"
        aria-label="JAL SAKSHI demo video"
        className="aspect-video w-full rounded-md border border-line bg-indigo-900"
      >
        <source src="/JalSakshi_Demo.mp4" type="video/mp4" />
        <track kind="captions" src="/JalSakshi_Demo.vtt" srcLang="en" label="English" />
      </video>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/control" className="btn btn-primary">
          Open the control room
        </Link>
        <a href="/research" className="btn btn-quiet">
          Read the research (PDF)
        </a>
      </div>
    </DocPage>
  );
}

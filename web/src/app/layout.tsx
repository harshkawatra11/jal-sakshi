import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Devanagari } from "next/font/google";
import { preconnect } from "react-dom";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });
const deva = IBM_Plex_Sans_Devanagari({ variable: "--font-plex-deva", subsets: ["devanagari"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "JAL SAKSHI: district water operations console",
  description: "An AI operations console for district water: it forecasts every village tank, plans the tankers, replans when something breaks, and asks the village if the water came.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The first request to the service then does not wait for the name lookup and the handshake.
  preconnect(process.env.NEXT_PUBLIC_API_URL!, { crossOrigin: "anonymous" });
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${deva.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}

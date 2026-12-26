import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Latin } from "next/font/google";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin", "latin-ext"] });
const anekDeva = Anek_Devanagari({ variable: "--font-anek-deva", subsets: ["devanagari"] });

export const metadata: Metadata = {
  title: "JAL SAKSHI: control room",
  description: "Warns before a desert village runs out of water, sends a tanker, then asks the village if it came.",
};

export const viewport: Viewport = { themeColor: "#141e3c" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${anek.variable} ${anekDeva.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}

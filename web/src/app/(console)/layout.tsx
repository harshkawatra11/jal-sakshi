import "maplibre-gl/dist/maplibre-gl.css";
import { Shell } from "@/components/shell/Shell";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}

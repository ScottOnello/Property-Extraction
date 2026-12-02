import { earthViews } from "@/lib/earth";
import { EarthSwitcher } from "./earth-switcher";

export function EarthPanel({ address }: { address: string }) {
  return <EarthSwitcher views={earthViews(address)} />;
}

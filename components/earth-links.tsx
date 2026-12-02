import { earthViews } from "@/lib/earth";

export function EarthLinks({ address, compact = false }: { address: string; compact?: boolean }) {
  const links = earthViews(address);
  return (
    <div className={compact ? "earth-links compact" : "earth-links"}>
      <a href={links.earth} target="_blank" rel="noreferrer">Google Earth</a>
      <a href={links.street} target="_blank" rel="noreferrer">Street View</a>
      {compact ? null : <a href={links.satellite} target="_blank" rel="noreferrer">Satellite</a>}
    </div>
  );
}

"use client";

import { useState } from "react";
import type { EarthViews } from "@/lib/earth";

export function EarthSwitcher({ views }: { views: EarthViews }) {
  const [mode, setMode] = useState<"street" | "satellite">("street");
  const src = mode === "street" ? views.embedStreet : views.embedSatellite;
  return (
    <section className="earth-panel" aria-labelledby="earth-title">
      <div className="section-head">
        <h2 id="earth-title">Google Earth the street</h2>
        <p>{views.configured ? "Street View and satellite use the Google Maps key." : "Open the street in Google Earth or Street View. Add Google_Maps_API for the embedded Street View."}</p>
      </div>
      <div className="segment earth-toggle" role="group" aria-label="Map style">
        <button type="button" className={mode === "street" ? "on" : ""} onClick={() => setMode("street")}>Street</button>
        <button type="button" className={mode === "satellite" ? "on" : ""} onClick={() => setMode("satellite")}>Satellite</button>
      </div>
      <iframe
        className="earth-frame"
        title={mode === "street" ? "Street View of this property" : "Satellite view of this property"}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
      <div className="earth-links">
        <a href={views.earth} target="_blank" rel="noreferrer">Open in Google Earth</a>
        <a href={views.street} target="_blank" rel="noreferrer">Open Street View</a>
        <a href={views.satellite} target="_blank" rel="noreferrer">Open satellite map</a>
      </div>
    </section>
  );
}

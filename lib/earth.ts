export type MapPoint = { lat: number; lng: number };

/** Vercel stores the Maps key as `Google_Maps_API`. `GOOGLE_MAPS_API_KEY` is the local fallback. */
export function mapsKey(): string {
  return process.env.Google_Maps_API?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim() || "";
}

export type EarthViews = {
  configured: boolean;
  earth: string;
  street: string;
  satellite: string;
  embedStreet: string;
  embedSatellite: string;
};

export function earthViews(address: string, point?: MapPoint | null): EarthViews {
  const query = address.trim();
  const q = encodeURIComponent(query);
  const location = point ? `${point.lat},${point.lng}` : query;
  const loc = encodeURIComponent(location);
  const key = mapsKey();
  return {
    configured: Boolean(key),
    earth: `https://earth.google.com/web/search/${q}`,
    street: point
      ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${point.lat},${point.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${q}&layer=c`,
    satellite: `https://www.google.com/maps/search/?api=1&query=${q}&basemap=satellite`,
    embedStreet: key
      ? `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&location=${loc}&fov=80`
      : `https://www.google.com/maps?q=${loc}&layer=c&output=embed`,
    embedSatellite: key
      ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${q}&zoom=18&maptype=satellite`
      : `https://maps.google.com/maps?q=${q}&z=18&t=k&output=embed`,
  };
}

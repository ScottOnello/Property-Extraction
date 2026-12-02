import { addressKey, cityFromAddress } from "./auction-model.ts";
import { mapsKey, type MapPoint } from "./earth.ts";

export type PhotoSource = "spark" | "zillow" | "google-earth" | "none";

export type ResolvedPhoto = {
  source: PhotoSource;
  label: string;
  detail: string;
  imageUrl: string | null;
  point: MapPoint | null;
};

export type PublicPhoto = {
  source: PhotoSource;
  label: string;
  detail: string;
  image: string | null;
  point: MapPoint | null;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type PhotoOptions = { fetchImpl?: FetchLike };

const SUCCESS_TTL = 12 * 60 * 60 * 1000;
const MISS_TTL = 30 * 60 * 1000;
const SPARK_BASE = "https://replication.sparkapi.com/Version/3/Reso/OData";

type CacheEntry = { expires: number; value: ResolvedPhoto };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ResolvedPhoto>>();
let sparkPausedUntil = 0;
let zillowPausedUntil = 0;

export function resetPhotoState(): void {
  cache.clear();
  inflight.clear();
  sparkPausedUntil = 0;
  zillowPausedUntil = 0;
}

export function sparkToken(): string {
  return process.env.SPARK_ACCESS_TOKEN?.trim() || process.env.SPARK_API_TOKEN?.trim() || "";
}

export function photoServices(): { spark: boolean; google: boolean } {
  return { spark: Boolean(sparkToken()), google: Boolean(mapsKey()) };
}

export function toPublicPhoto(photo: ResolvedPhoto, id: string): PublicPhoto {
  return {
    source: photo.source,
    label: photo.label,
    detail: photo.detail,
    image: photo.imageUrl ? `/api/photos/${encodeURIComponent(id)}/image` : null,
    point: photo.point,
  };
}

type ParsedStreet = {
  streetLine: string;
  number: string | null;
  streetName: string | null;
  city: string | null;
  postalCode: string | null;
};

const DIRECTION = /^(n|s|e|w|ne|nw|se|sw|north|south|east|west)$/i;
const SUFFIX = /^(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|way|blvd|boulevard|cir|circle|loop|hwy|highway|pkwy|parkway|trail|pl|place|ter|terrace)$/i;

export function parseStreetAddress(address: string): ParsedStreet {
  const city = cityFromAddress(address);
  const knownCity = city !== "Unspecified" ? city : null;
  let line = address;
  if (knownCity) {
    const index = line.toLowerCase().lastIndexOf(knownCity.toLowerCase());
    if (index > 0) line = line.slice(0, index);
  }
  line = (line.split(/\b(?:alaska|ak)\b/i)[0] ?? line).replace(/\b\d{5}(?:-\d{4})?\b/g, "");
  line = line.replace(/\./g, " ").replace(/\b(\d+)\s+(st|nd|rd|th)\b/gi, "$1$2").replace(/[,\s#-]+$/g, "").replace(/\s+/g, " ").trim();
  const match = line.match(/^(nhn|\d+[a-z]?(?:-\d+)?)\s+(.+)$/i);
  const number = match && !/^nhn$/i.test(match[1]) ? match[1] : null;
  const words = (match ? match[2] : line).split(/\s+/).filter(Boolean);
  while (words.length && DIRECTION.test(words[0])) words.shift();
  while (words.length && SUFFIX.test(words[words.length - 1])) words.pop();
  const streetName = words.join(" ").trim();
  const postal = address.match(/\b(\d{5})(?:-\d{4})?\b/);
  return {
    streetLine: line,
    number,
    streetName: streetName.length >= 2 ? streetName : null,
    city: knownCity,
    postalCode: postal?.[1] ?? null,
  };
}

function odata(value: string): string {
  return value.replace(/'/g, "''");
}

export function buildSparkFilters(address: string): string[] {
  const parsed = parseStreetAddress(address);
  const filters: string[] = [];
  const name = parsed.streetName ? odata(parsed.streetName) : null;
  const number = parsed.number ? odata(parsed.number) : null;
  const city = parsed.city ? odata(parsed.city) : null;
  if (number && name && parsed.postalCode) filters.push(`PostalCode eq '${parsed.postalCode}' and StreetNumber eq '${number}' and contains(StreetName,'${name}')`);
  if (number && name && city) filters.push(`City eq '${city}' and StreetNumber eq '${number}' and contains(StreetName,'${name}')`);
  if (number && name) filters.push(`StateOrProvince eq 'AK' and StreetNumber eq '${number}' and contains(StreetName,'${name}')`);
  if (!number && name && city) filters.push(`City eq '${city}' and contains(StreetName,'${name}')`);
  if (parsed.streetLine.length >= 6) filters.push(`contains(UnparsedAddress,'${odata(parsed.streetLine)}')`);
  return [...new Set(filters)];
}

function mediaUrl(entry: Record<string, unknown>): string | null {
  const candidates = [entry.MediaURL, entry.Uri1600, entry.Uri1280, entry.Uri1024, entry.Uri800, entry.UriLarge, entry.Uri640];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.startsWith("https://")) return candidate;
  }
  return null;
}

function asRecords(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
  if (value && typeof value === "object" && Array.isArray((value as { value?: unknown }).value)) {
    return asRecords((value as { value: unknown }).value);
  }
  return [];
}

export function photoFromSparkPayload(payload: unknown): string | null {
  const root = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const reso = asRecords(root.value);
  const legacyRoot = root.D && typeof root.D === "object" ? root.D as Record<string, unknown> : {};
  const legacy = asRecords(legacyRoot.Results).map((row) => {
    const fields = row.StandardFields && typeof row.StandardFields === "object" ? row.StandardFields as Record<string, unknown> : row;
    return fields;
  });
  const listings = reso.length ? reso : legacy;
  let fallback: string | null = null;
  for (const listing of listings) {
    const media = asRecords(listing.Media ?? listing.Photos);
    const ranked = media.map((item) => ({
      url: mediaUrl(item),
      preferred: item.PreferredPhotoYN === true || item.Primary === true ? 0 : 1,
      order: Number(item.Order ?? item.Name ?? 99) || 99,
      skip: /floor\s*plan/i.test(String(item.ImageOf ?? item.MediaCategory ?? "")),
    })).filter((item) => item.url && !item.skip);
    ranked.sort((a, b) => a.preferred - b.preferred || a.order - b.order);
    if (ranked[0]?.url) return ranked[0].url;
    if (!fallback) fallback = mediaUrl(listing);
  }
  return fallback;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function sparkPhoto(address: string, fetchImpl: FetchLike): Promise<string | null> {
  const token = sparkToken();
  if (!token || sparkPausedUntil > Date.now()) return null;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "User-Agent": "AnchorFieldDesk/1.0",
  };
  for (const filter of buildSparkFilters(address)) {
    const url = `${process.env.SPARK_API_BASE?.trim() || SPARK_BASE}/Property?$top=5&$expand=Media&$filter=${encodeURIComponent(filter)}`;
    let response: Response;
    try {
      response = await fetchImpl(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8_000) });
    } catch {
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      sparkPausedUntil = Date.now() + 15 * 60 * 1000;
      return null;
    }
    if (!response.ok) continue;
    const photo = photoFromSparkPayload(await readJson(response));
    if (photo) return photo;
  }
  return null;
}

type ZillowHit = { url: string | null; point: MapPoint | null };

function zillowScore(address: string, display: string, meta: Record<string, unknown>): number {
  const want = addressKey(address);
  const got = addressKey(display);
  let score = 0;
  if (want && got && (want.includes(got) || got.includes(want))) score += 5;
  const number = String(meta.streetNumber ?? "");
  if (number && new RegExp(`\\b${number}\\b`).test(address)) score += 3;
  const zip = String(meta.zipCode ?? "");
  if (zip && address.includes(zip)) score += 2;
  if (!meta.unitNumber) score += 1;
  return score;
}

async function zillowPhoto(address: string, fetchImpl: FetchLike): Promise<ZillowHit> {
  if (zillowPausedUntil > Date.now()) return { url: null, point: null };
  const endpoint = `https://www.zillowstatic.com/autocomplete/v3/suggestions?q=${encodeURIComponent(address)}`;
  let payload: unknown;
  try {
    const response = await fetchImpl(endpoint, {
      headers: { Accept: "application/json", "User-Agent": "AnchorFieldDesk/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) return { url: null, point: null };
    payload = await readJson(response);
  } catch {
    return { url: null, point: null };
  }
  const results = payload && typeof payload === "object" ? asRecords((payload as { results?: unknown }).results) : [];
  const ranked = results.map((result) => {
    const meta = result.metaData && typeof result.metaData === "object" ? result.metaData as Record<string, unknown> : {};
    const lat = Number(meta.lat);
    const lng = Number(meta.lng);
    return {
      score: zillowScore(address, String(result.display ?? ""), meta),
      zpid: String(meta.zpid ?? ""),
      display: String(result.display ?? ""),
      point: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
    };
  }).filter((item) => item.zpid).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best) return { url: null, point: null };
  const slug = best.display.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
  const pageUrl = `https://www.zillow.com/homedetails/${slug}/${best.zpid}_zpid/`;
  try {
    const response = await fetchImpl(pageUrl, {
      headers: {
        Accept: "text/html",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
      redirect: "follow",
    });
    if (response.status === 401 || response.status === 403 || response.status === 429) {
      zillowPausedUntil = Date.now() + 10 * 60 * 1000;
      return { url: null, point: best.point };
    }
    if (!response.ok) return { url: null, point: best.point };
    const html = await response.text();
    const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["'](https:[^"']+)["']/i)
      ?? html.match(/<meta[^>]+content=["'](https:[^"']+)["'][^>]+property=["']og:image["']/i);
    const cdn = html.match(/https:\/\/photos\.zillowstatic\.com\/fp\/[A-Za-z0-9_-]+[^"'\\\s<]*/);
    const image = og?.[1] ?? cdn?.[0] ?? null;
    return { url: image && image.startsWith("https://") ? image : null, point: best.point };
  } catch {
    return { url: null, point: best.point };
  }
}

async function googlePhoto(address: string, point: MapPoint | null, fetchImpl: FetchLike): Promise<{ url: string; detail: string } | null> {
  const key = mapsKey();
  if (!key) return null;
  const location = point ? `${point.lat},${point.lng}` : address;
  const encoded = encodeURIComponent(location);
  const metaUrl = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${encoded}&source=outdoor&key=${encodeURIComponent(key)}`;
  try {
    const response = await fetchImpl(metaUrl, { cache: "no-store", signal: AbortSignal.timeout(6_000) });
    const body = await readJson(response) as { status?: string } | null;
    if (response.ok && body?.status === "OK") {
      return {
        detail: "Street View",
        url: `https://maps.googleapis.com/maps/api/streetview?size=800x500&location=${encoded}&source=outdoor&key=${encodeURIComponent(key)}`,
      };
    }
    if (body?.status === "REQUEST_DENIED") return null;
  } catch {
    return null;
  }
  return {
    detail: "Satellite",
    url: `https://maps.googleapis.com/maps/api/staticmap?center=${encoded}&zoom=18&size=800x500&maptype=satellite&key=${encodeURIComponent(key)}`,
  };
}

function settle(source: PhotoSource, label: string, detail: string, imageUrl: string | null, point: MapPoint | null): ResolvedPhoto {
  return { source, label, detail, imageUrl, point };
}

async function lookup(address: string, options?: PhotoOptions): Promise<ResolvedPhoto> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const spark = await sparkPhoto(address, fetchImpl);
  if (spark) return settle("spark", "Spark", "", spark, null);
  const zillow = await zillowPhoto(address, fetchImpl);
  if (zillow.url) return settle("zillow", "Zillow", "", zillow.url, zillow.point);
  const google = await googlePhoto(address, zillow.point, fetchImpl);
  if (google) return settle("google-earth", "Google Earth", google.detail, google.url, zillow.point);
  return settle("none", "No photo", "", null, zillow.point);
}

export async function resolvePhoto(address: string, options?: PhotoOptions): Promise<ResolvedPhoto> {
  if (!address.trim()) return settle("none", "No photo", "", null, null);
  if (options?.fetchImpl) return lookup(address, options);
  const key = `${addressKey(address)}|${sparkToken() ? "spark" : ""}|${mapsKey() ? "maps" : ""}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const pending = inflight.get(key);
  if (pending) return pending;
  const promise = lookup(address).then((value) => {
    cache.set(key, { value, expires: Date.now() + (value.imageUrl ? SUCCESS_TTL : MISS_TTL) });
    inflight.delete(key);
    return value;
  }).catch((error) => {
    inflight.delete(key);
    throw error;
  });
  inflight.set(key, promise);
  return promise;
}

export function photoNeedsProxy(url: string): boolean {
  return /[?&]key=/i.test(url) || /maps\.googleapis\.com/i.test(url);
}

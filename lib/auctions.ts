import { cache } from "react";
import {
  HOLDINGS_GID,
  HOLDINGS_TITLE,
  LIBRARY_GID,
  LIBRARY_TITLE,
  PAST_GID,
  PAST_TITLE,
  SOLD_GID,
  SOLD_TITLE,
  STRONG_GID,
  STRONG_TITLE,
  UPCOMING_GID,
  UPCOMING_TITLE,
  type AuctionRecord,
  type AuctionSource,
  type PropertyView,
  parseAuctionSheet,
} from "./auction-model";

export const AUCTION_TAG = "auction-desk";
export const DEFAULT_SHEET_ID = "1k4RcbIUuo82_XlMSwj76K_P2x4oJwmWOzxy0Q28P87s";

const TABS: Array<{ source: AuctionSource; gid: string; title: string; env: string }> = [
  { source: "upcoming", gid: UPCOMING_GID, title: UPCOMING_TITLE, env: "GOOGLE_SHEET_UPCOMING_GID" },
  { source: "library", gid: LIBRARY_GID, title: LIBRARY_TITLE, env: "GOOGLE_SHEET_LIBRARY_GID" },
  { source: "past", gid: PAST_GID, title: PAST_TITLE, env: "GOOGLE_SHEET_PAST_GID" },
  { source: "sold", gid: SOLD_GID, title: SOLD_TITLE, env: "GOOGLE_SHEET_SOLD_GID" },
  { source: "strong", gid: STRONG_GID, title: STRONG_TITLE, env: "GOOGLE_SHEET_STRONG_GID" },
  { source: "holdings", gid: HOLDINGS_GID, title: HOLDINGS_TITLE, env: "GOOGLE_SHEET_HOLDINGS_GID" },
];

export type DeskSnapshot = {
  ok: boolean;
  warning: string | null;
  fetchedAt: string;
  sheetId: string;
  library: AuctionRecord[];
  upcoming: AuctionRecord[];
  past: AuctionRecord[];
  sold: AuctionRecord[];
  strong: AuctionRecord[];
  holdings: AuctionRecord[];
};

export function sheetIdFromEnv(): string {
  const value = process.env.GOOGLE_SHEET_ID?.trim();
  return value || DEFAULT_SHEET_ID;
}

function gidFromEnv(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value && /^\d+$/.test(value) ? value : fallback;
}

function csvUrl(sheetId: string, gid: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv&gid=${encodeURIComponent(gid)}`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "TimeoutError") return "The request timed out.";
  if (error instanceof Error) return error.message;
  return "Unexpected fetch error.";
}

async function fetchCsv(url: string, fresh: boolean): Promise<string> {
  const busted = fresh ? `${url}&cb=${Date.now()}` : url;
  const response = await fetch(busted, {
    headers: { Accept: "text/csv,text/plain,*/*", "User-Agent": "AnchorFieldDesk/1.0", "Cache-Control": "no-cache" },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error(`Google Sheets returned HTTP ${response.status}.`);
  const text = await response.text();
  const sample = text.slice(0, 200).toLowerCase();
  if (!text.trim() || sample.includes("<!doctype html") || sample.includes("<html")) {
    throw new Error("The sheet did not return CSV. Confirm it is shared as anyone with the link can view.");
  }
  return text;
}

async function loadTab(sheetId: string, gid: string, title: string, source: AuctionSource, fresh: boolean): Promise<AuctionRecord[]> {
  const csv = await fetchCsv(csvUrl(sheetId, gid), fresh);
  return parseAuctionSheet(csv, source, { gid, title });
}

export async function loadAuctionDesk(fresh = false): Promise<DeskSnapshot> {
  const sheetId = sheetIdFromEnv();
  const warnings: string[] = [];
  const loaded = await Promise.all(TABS.map(async (tab) => {
    try {
      const records = await loadTab(sheetId, gidFromEnv(tab.env, tab.gid), tab.title, tab.source, fresh);
      return { source: tab.source, records, warning: null as string | null };
    } catch (error) {
      return { source: tab.source, records: [] as AuctionRecord[], warning: `${tab.title} did not load. ${errorMessage(error)}` };
    }
  }));
  const bySource = Object.fromEntries(loaded.map((item) => [item.source, item.records])) as Record<AuctionSource, AuctionRecord[]>;
  for (const item of loaded) if (item.warning) warnings.push(item.warning);
  return {
    ok: warnings.length === 0,
    warning: warnings.length ? warnings.join(" ") : null,
    fetchedAt: new Date().toISOString(),
    sheetId,
    library: bySource.library,
    upcoming: bySource.upcoming,
    past: bySource.past,
    sold: bySource.sold,
    strong: bySource.strong,
    holdings: bySource.holdings,
  };
}

export const getAuctionDesk = cache(() => loadAuctionDesk(false));

export function allRecords(snapshot: DeskSnapshot): AuctionRecord[] {
  return [...snapshot.upcoming, ...snapshot.library, ...snapshot.past, ...snapshot.sold, ...snapshot.strong, ...snapshot.holdings];
}

export function recordsFor(snapshot: DeskSnapshot, view: PropertyView): AuctionRecord[] {
  if (view === "all") return allRecords(snapshot);
  return snapshot[view];
}

export function findRecord(snapshot: DeskSnapshot, id: string): AuctionRecord | null {
  return allRecords(snapshot).find((record) => record.id === id) ?? null;
}

export function findRecordsByAddress(snapshot: DeskSnapshot, addressKey: string): AuctionRecord[] {
  return [...snapshot.library, ...snapshot.upcoming].filter((record) => record.addressKey === addressKey);
}

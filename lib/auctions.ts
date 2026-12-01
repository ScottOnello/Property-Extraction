import { cache } from "react";
import {
  LIBRARY_GID,
  LIBRARY_TITLE,
  UPCOMING_GID,
  UPCOMING_TITLE,
  type AuctionRecord,
  type AuctionSource,
  parseAuctionSheet,
} from "./auction-model";

export const AUCTION_TAG = "auction-desk";
export const DEFAULT_SHEET_ID = "1k4RcbIUuo82_XlMSwj76K_P2x4oJwmWOzxy0Q28P87s";

export type DeskSnapshot = {
  ok: boolean;
  warning: string | null;
  fetchedAt: string;
  sheetId: string;
  library: AuctionRecord[];
  upcoming: AuctionRecord[];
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

async function fetchCsv(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { Accept: "text/csv,text/plain,*/*", "User-Agent": "AnchorFieldDesk/1.0" },
    next: { revalidate: 120, tags: [AUCTION_TAG] },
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

async function loadTab(sheetId: string, gid: string, title: string, source: AuctionSource): Promise<AuctionRecord[]> {
  const csv = await fetchCsv(csvUrl(sheetId, gid));
  return parseAuctionSheet(csv, source, { gid, title });
}

export async function loadAuctionDesk(): Promise<DeskSnapshot> {
  const sheetId = sheetIdFromEnv();
  const libraryGid = gidFromEnv("GOOGLE_SHEET_LIBRARY_GID", LIBRARY_GID);
  const upcomingGid = gidFromEnv("GOOGLE_SHEET_UPCOMING_GID", UPCOMING_GID);
  const warnings: string[] = [];
  const [libraryResult, upcomingResult] = await Promise.allSettled([
    loadTab(sheetId, libraryGid, LIBRARY_TITLE, "library"),
    loadTab(sheetId, upcomingGid, UPCOMING_TITLE, "upcoming"),
  ]);
  const library = libraryResult.status === "fulfilled" ? libraryResult.value : [];
  const upcoming = upcomingResult.status === "fulfilled" ? upcomingResult.value : [];
  if (libraryResult.status === "rejected") warnings.push(`Property Library did not load. ${errorMessage(libraryResult.reason)}`);
  if (upcomingResult.status === "rejected") warnings.push(`Upcoming auctions did not load. ${errorMessage(upcomingResult.reason)}`);
  return {
    ok: warnings.length === 0,
    warning: warnings.length ? warnings.join(" ") : null,
    fetchedAt: new Date().toISOString(),
    sheetId,
    library,
    upcoming,
  };
}

export const getAuctionDesk = cache(loadAuctionDesk);

export function findRecord(snapshot: DeskSnapshot, id: string): AuctionRecord | null {
  return snapshot.upcoming.find((record) => record.id === id) ?? snapshot.library.find((record) => record.id === id) ?? null;
}

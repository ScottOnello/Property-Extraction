import { createSign } from "node:crypto";
import type { AuctionRecord } from "./auction-model";

export const OUTCOME_TAB = "Field Outcomes";

export const OUTCOMES = [
  "Scheduled",
  "Won",
  "Sold to 3rd Party",
  "Back to Beneficiary / BTB",
  "Postponed",
  "Cancelled",
] as const;

export type OutcomeName = (typeof OUTCOMES)[number];

export type OutcomeWrite = {
  outcome: OutcomeName;
  winningBid: string;
  postponedTo: string;
  notes: string;
};

export type WriteResult = {
  configured: boolean;
  written: boolean;
  sourceUpdated: boolean;
  message: string;
};

type TokenCache = { token: string; expires: number };
let tokenCache: TokenCache | null = null;

export function sheetsWriteConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() && process.env.GOOGLE_PRIVATE_KEY?.trim());
}

function privateKey(): string {
  let raw = process.env.GOOGLE_PRIVATE_KEY?.trim() ?? "";
  if (raw.startsWith('"') && raw.endsWith('"')) raw = raw.slice(1, -1);
  return raw.replace(/\\n/g, "\n");
}

function base64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

async function accessToken(): Promise<string> {
  if (tokenCache && tokenCache.expires > Date.now() + 60_000) return tokenCache.token;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const key = privateKey();
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  signer.end();
  const assertion = `${header}.${payload}.${signer.sign(key).toString("base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { access_token?: string; error_description?: string; error?: string };
  if (!response.ok || !body.access_token) {
    throw new Error(body.error_description || body.error || "Google rejected the service account.");
  }
  tokenCache = { token: body.access_token, expires: Date.now() + 50 * 60 * 1000 };
  return body.access_token;
}

async function sheets(token: string, path: string, init?: RequestInit) {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || `Google Sheets returned HTTP ${response.status}.`);
  return body;
}

function quoteTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetTitles(token: string, spreadsheetId: string): Promise<Map<number, string>> {
  const meta = await sheets(token, `${spreadsheetId}?fields=sheets.properties(sheetId,title)`) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const titles = new Map<number, string>();
  for (const sheet of meta.sheets ?? []) {
    if (sheet.properties?.sheetId != null && sheet.properties.title) titles.set(sheet.properties.sheetId, sheet.properties.title);
  }
  return titles;
}

async function ensureOutcomeTab(token: string, spreadsheetId: string, titles: Map<number, string>) {
  if ([...titles.values()].includes(OUTCOME_TAB)) return;
  await sheets(token, `${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title: OUTCOME_TAB } } }] }),
  });
  await sheets(token, `${spreadsheetId}/values/${encodeURIComponent(`${quoteTitle(OUTCOME_TAB)}!A1:I1`)}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({
      range: `${quoteTitle(OUTCOME_TAB)}!A1:I1`,
      values: [["Timestamp (Alaska)", "Property ID", "Address", "Source tab", "Sheet row", "Outcome", "Winning bid", "Postponed to", "Field notes"]],
    }),
  });
}

function alaskaStamp(now = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Anchorage",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(now);
}

function sheetDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${Number(month)}/${Number(day)}/${year}`;
}

export async function writeAuctionOutcome(record: AuctionRecord, input: OutcomeWrite, spreadsheetId: string): Promise<WriteResult> {
  if (!sheetsWriteConfigured()) {
    return { configured: false, written: false, sourceUpdated: false, message: "Google Sheets write-back is not configured. The outcome stays on this phone." };
  }
  const token = await accessToken();
  const titles = await sheetTitles(token, spreadsheetId);
  await ensureOutcomeTab(token, spreadsheetId, titles);
  const stamp = alaskaStamp();
  await sheets(token, `${spreadsheetId}/values/${encodeURIComponent(`${quoteTitle(OUTCOME_TAB)}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({
      values: [[stamp, record.id, record.address, record.sheetTitle, record.sheetRow, input.outcome, input.winningBid, input.postponedTo, input.notes]],
    }),
  });

  const gid = Number(record.sheetGid);
  const title = titles.get(gid) || record.sheetTitle;
  if (record.source !== "library" && record.source !== "upcoming") {
    return {
      configured: true,
      written: true,
      sourceUpdated: false,
      message: `Saved the log in ${OUTCOME_TAB}. ${title} keeps its own columns, so row ${record.sheetRow} was not overwritten.`,
    };
  }
  try {
    const notesRange = `${quoteTitle(title)}!T${record.sheetRow}`;
    const current = await sheets(token, `${spreadsheetId}/values/${encodeURIComponent(notesRange)}`) as { values?: string[][] };
    const existing = current.values?.[0]?.[0] ?? "";
    const bid = input.winningBid ? ` · bid ${input.winningBid}` : "";
    const postponed = input.outcome === "Postponed" && input.postponedTo ? ` · new date ${sheetDate(input.postponedTo)}` : "";
    const note = input.notes ? ` · ${input.notes}` : "";
    const line = `[${stamp} AK] ${input.outcome}${bid}${postponed}${note}`;
    const data = [
      { range: `${quoteTitle(title)}!O${record.sheetRow}`, values: [[input.outcome]] },
      { range: notesRange, values: [[existing ? `${existing}\n${line}` : line]] },
    ];
    await sheets(token, `${spreadsheetId}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
    });
    return { configured: true, written: true, sourceUpdated: true, message: `Saved to ${OUTCOME_TAB} and updated ${title} row ${record.sheetRow}.` };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Source row update failed.";
    return {
      configured: true,
      written: true,
      sourceUpdated: false,
      message: `Saved the log in ${OUTCOME_TAB}. The source row was not updated: ${reason}`,
    };
  }
}

function columnLetter(index: number): string {
  let value = index + 1;
  let letters = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}

function headerName(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function sheetColumns(token: string, spreadsheetId: string, title: string): Promise<Map<string, number>> {
  const range = `${quoteTitle(title)}!A1:AZ8`;
  const body = await sheets(token, `${spreadsheetId}/values/${encodeURIComponent(range)}`) as { values?: string[][] };
  const rows = body.values ?? [];
  const header = rows.find((row) => row.some((cell) => headerName(cell) === "next auction date")) ?? rows.find((row) => row.some((cell) => headerName(cell) === "address")) ?? [];
  const columns = new Map<string, number>();
  header.forEach((cell, index) => {
    const name = headerName(cell);
    if (name && !columns.has(name)) columns.set(name, index);
  });
  return columns;
}

function columnIndex(columns: Map<string, number>, names: string[]): number {
  for (const name of names) {
    const index = columns.get(headerName(name));
    if (index != null) return index;
  }
  return -1;
}

export async function writePostponement(records: AuctionRecord[], nextAuctionDate: string, note: string, spreadsheetId: string): Promise<WriteResult> {
  if (!sheetsWriteConfigured()) {
    return {
      configured: false,
      written: false,
      sourceUpdated: false,
      message: "The auction date was not written to the Google Sheet. Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY on Vercel, and share the sheet with that account as Editor.",
    };
  }
  if (!records.length) {
    return { configured: true, written: false, sourceUpdated: false, message: "That address is not on Property Library or Upcoming auctions, so the date was not written." };
  }
  const token = await accessToken();
  const titles = await sheetTitles(token, spreadsheetId);
  const stamp = alaskaStamp();
  const sheetDateValue = sheetDate(nextAuctionDate);
  const unique = new Map<string, { record: AuctionRecord; title: string }>();
  for (const record of records) {
    const title = titles.get(Number(record.sheetGid)) || record.sheetTitle;
    unique.set(`${title}:${record.sheetRow}`, { record, title });
  }
  const byTitle = new Map<string, Array<{ record: AuctionRecord; title: string }>>();
  for (const target of unique.values()) byTitle.set(target.title, [...(byTitle.get(target.title) ?? []), target]);
  const columnsByTitle = new Map<string, Map<string, number>>();
  for (const title of byTitle.keys()) columnsByTitle.set(title, await sheetColumns(token, spreadsheetId, title));

  const prepared: Array<{ title: string; record: AuctionRecord; date: number; status: number; seen: number; quick: number; scott: number }> = [];
  const skipped: string[] = [];
  for (const [title, targets] of byTitle) {
    const columns = columnsByTitle.get(title) ?? new Map<string, number>();
    const date = columnIndex(columns, ["next auction date"]);
    if (date < 0) {
      skipped.push(title);
      continue;
    }
    for (const target of targets) {
      prepared.push({
        title,
        record: target.record,
        date,
        status: columnIndex(columns, ["status"]),
        seen: columnIndex(columns, ["auction dates seen"]),
        quick: columnIndex(columns, ["quick notes"]),
        scott: columnIndex(columns, ["scott notes"]),
      });
    }
  }
  if (!prepared.length) {
    return { configured: true, written: false, sourceUpdated: false, message: `The auction date was not written. No matching tab has a Next Auction Date column${skipped.length ? ` (${skipped.join(", ")})` : ""}.` };
  }

  const reads = prepared.flatMap((item) => [item.seen, item.quick, item.scott].filter((index) => index >= 0).map((index) => `${quoteTitle(item.title)}!${columnLetter(index)}${item.record.sheetRow}`));
  const current = reads.length
    ? await sheets(token, `${spreadsheetId}/values:batchGet?${reads.map((range) => `ranges=${encodeURIComponent(range)}`).join("&")}`) as { valueRanges?: Array<{ range?: string; values?: string[][] }> }
    : { valueRanges: [] };
  const existing = new Map<string, string>();
  for (const range of current.valueRanges ?? []) {
    if (range.range) existing.set(range.range.replace(/'/g, ""), range.values?.[0]?.[0] ?? "");
  }
  const cellValue = (title: string, index: number, row: number, fallback: string) => {
    if (index < 0) return fallback;
    const key = `${title}!${columnLetter(index)}${row}`;
    for (const [range, value] of existing) if (range.endsWith(key) || range.includes(`!${columnLetter(index)}${row}`)) return value;
    return fallback;
  };

  const data = prepared.flatMap((item) => {
    const previous = item.record.nextAuctionRaw || (item.record.nextAuctionDate ? sheetDate(item.record.nextAuctionDate) : "");
    const line = `[${stamp} AK] Postponed${previous ? ` from ${previous}` : ""} to ${sheetDateValue}.${note ? ` ${note}` : ""}`;
    const quoted = quoteTitle(item.title);
    const updates = [{ range: `${quoted}!${columnLetter(item.date)}${item.record.sheetRow}`, values: [[sheetDateValue]] }];
    if (item.status >= 0) updates.push({ range: `${quoted}!${columnLetter(item.status)}${item.record.sheetRow}`, values: [["Postponed"]] });
    if (item.seen >= 0) {
      const seen = new Set(cellValue(item.title, item.seen, item.record.sheetRow, item.record.auctionDatesSeen).split(",").map((part) => part.trim()).filter(Boolean));
      if (previous) seen.add(previous);
      seen.add(sheetDateValue);
      updates.push({ range: `${quoted}!${columnLetter(item.seen)}${item.record.sheetRow}`, values: [[ [...seen].join(", ") ]] });
    }
    for (const [index, fallback] of [[item.quick, item.record.quickNotes], [item.scott, item.record.scottNotes]] as Array<[number, string]>) {
      if (index < 0) continue;
      const currentNotes = cellValue(item.title, index, item.record.sheetRow, fallback);
      updates.push({ range: `${quoted}!${columnLetter(index)}${item.record.sheetRow}`, values: [[currentNotes && !currentNotes.includes(line) ? `${currentNotes}\n${line}` : currentNotes || line]] });
    }
    return updates;
  });
  await sheets(token, `${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
  const tabs = [...new Set(prepared.map((item) => item.title))].join(" and ");
  const missed = skipped.length ? ` Skipped ${skipped.join(", ")} because it has no Next Auction Date column.` : "";
  return {
    configured: true,
    written: true,
    sourceUpdated: true,
    message: `Postponed to ${sheetDateValue} on ${tabs}. Next Auction Date, Status, Auction Dates Seen, Quick Notes, and Scott Notes were updated.${missed}`,
  };
}

export function normalizeOutcome(input: unknown): OutcomeWrite | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  const outcome = OUTCOMES.find((item) => item === body.outcome);
  if (!outcome) return null;
  const winningBid = String(body.winningBid ?? "").trim().slice(0, 40);
  const notes = String(body.notes ?? "").trim().slice(0, 4000);
  const postponedRaw = String(body.postponedTo ?? "").trim();
  const postponedTo = /^\d{4}-\d{2}-\d{2}$/.test(postponedRaw) ? postponedRaw : "";
  if (outcome === "Postponed" && postponedRaw && !postponedTo) return null;
  return { outcome, winningBid, postponedTo, notes };
}

import { parseCsv } from "./csv.ts";
import { daysBetween, formatSheetDate } from "./format.ts";

export type AuctionSource = "upcoming" | "library";

export type StatusKind = "scheduled" | "postponed" | "cancelled" | "sold" | "btb" | "other" | "unspecified";

export type AuctionRecord = {
  id: string;
  source: AuctionSource;
  sourceLabel: string;
  sheetTitle: string;
  sheetGid: string;
  sheetRow: number;
  address: string;
  addressKey: string;
  locationListing: string;
  listingUrl: string | null;
  priority: string;
  priorityFlagged: boolean;
  nextAuctionDate: string | null;
  nextAuctionRaw: string;
  saleTime: string | null;
  priceOwed: number | null;
  priceOwedRaw: string;
  estResale: number | null;
  estResaleRaw: string;
  layout: string;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  yearBuilt: number | null;
  listingLocation: string;
  owner: string;
  trustee: string;
  trusteeKey: string;
  lotBlockPlat: string;
  fullNotice: string;
  status: string;
  statusKind: StatusKind;
  quickNotes: string;
  stage: string;
  auctionDatesSeen: string;
  timesAppeared: string;
  scottNotes: string;
  fileNumbers: string[];
  city: string;
};

export const STATUS_LABEL: Record<StatusKind, string> = {
  scheduled: "Scheduled",
  postponed: "Postponed",
  cancelled: "Canceled",
  sold: "Sold",
  btb: "Back to beneficiary",
  other: "Historical/Unverified",
  unspecified: "Historical/Unverified",
};

export const DESK_STATUS_LABEL = {
  scheduled: "Scheduled",
  postponed: "Postponed",
  sold: "Sold",
  canceled: "Canceled",
  historical: "Historical/Unverified",
} as const;

export type DeskStatus = keyof typeof DESK_STATUS_LABEL;

export function deskStatus(record: Pick<AuctionRecord, "statusKind">): DeskStatus {
  if (record.statusKind === "scheduled") return "scheduled";
  if (record.statusKind === "postponed") return "postponed";
  if (record.statusKind === "sold") return "sold";
  if (record.statusKind === "cancelled") return "canceled";
  return "historical";
}

export const LIBRARY_GID = "1836581004";
export const UPCOMING_GID = "1580993628";
export const LIBRARY_TITLE = "Property Library";
export const UPCOMING_TITLE = "Upcoming auctions";

const PLACES = [
  "Delta Junction", "Cooper Landing", "Eagle River", "North Pole", "Anchor Point", "Fritz Creek",
  "Clam Gulch", "Moose Pass", "King Salmon", "Big Lake", "Dutch Harbor", "Fort Greely", "Funny River",
  "Glacier View", "Trapper Creek", "Two Rivers", "Chena Ridge", "Kalifornsky", "Meadow Lakes",
  "Anchorage", "Fairbanks", "Wasilla", "Palmer", "Juneau", "Soldotna", "Ketchikan", "Sitka", "Kodiak",
  "Homer", "Kenai", "Bethel", "Seward", "Valdez", "Nome", "Kotzebue", "Utqiagvik", "Barrow", "Dillingham",
  "Cordova", "Petersburg", "Wrangell", "Haines", "Skagway", "Gustavus", "Hoonah", "Klawock", "Unalaska",
  "Glennallen", "Copper Center", "Talkeetna", "Willow", "Houston", "Chugiak", "Girdwood", "Whittier", "Sterling", "Nikiski",
  "Ninilchik", "Kasilof", "Sutton", "Chickaloon", "Healy", "Cantwell", "Nenana", "Salcha", "Ester", "Tok",
  "Naknek", "Skwentna", "Tyonek", "Seldovia", "Douglas", "Auke Bay", "Indian", "Hope", "Butte", "Knik",
  "Anderson", "Mentasta", "Slana", "Aniak", "McGrath", "Galena", "Yakutat", "Adak", "Unalakleet",
].sort((a, b) => b.length - a.length);

const STREET_SUFFIX = /^(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|way|blvd|cir|circle|loop|hwy|highway|pkwy|parkway|trail|place|pl|ter|terrace|unit|apt)$/i;

export function addressKey(address: string): string {
  return address
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/^:\s*/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function statusKind(raw: string): StatusKind {
  const value = raw.trim().toLowerCase();
  if (!value) return "unspecified";
  if (/back to ben|beneficiary|\bbtb\b/.test(value)) return "btb";
  if (/cancel|cacnel/.test(value)) return "cancelled";
  if (/postpon|reschedul/.test(value)) return "postponed";
  if (/\bsold\b/.test(value)) return "sold";
  if (/going\s*to\s*auct|^auction$|\bscheduled\b/.test(value)) return "scheduled";
  return "other";
}

export function statusLabel(record: Pick<AuctionRecord, "status" | "statusKind">): string {
  if (record.statusKind === "btb") return STATUS_LABEL.btb;
  if (record.statusKind === "cancelled") return "Canceled";
  if (!record.status || record.status.length > 32) return DESK_STATUS_LABEL[deskStatus(record)];
  if (record.statusKind === "unspecified" || record.statusKind === "other") return record.statusKind === "unspecified" ? DESK_STATUS_LABEL.historical : record.status;
  return record.status;
}

export function parseLooseNumber(raw: string): number | null {
  const match = raw.trim().replace(/[$,]/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

export function parseDate(raw: string): string | null {
  const value = raw.trim();
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return safeIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!us) return null;
  const year = us[3].length === 2 ? 2000 + Number(us[3]) : Number(us[3]);
  return safeIso(year, Number(us[1]), Number(us[2]));
}

function safeIso(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function titleCase(value: string): string {
  return value.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
}

function knownPlace(value: string): string | null {
  const cleaned = value.trim().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "");
  const found = PLACES.find((place) => place.toLowerCase() === cleaned.toLowerCase());
  return found ? titleCase(found) : null;
}

export function cityFromAddress(address: string): string {
  const beforeState = address.split(/\b(?:AK|Alaska)\b/i)[0] ?? address;
  const tail = (beforeState.split(",").pop() ?? beforeState).replace(/[-#]/g, " ");
  const words = tail.split(/\s+/).map((word) => word.replace(/[^a-z'-]/gi, "")).filter(Boolean);
  for (const size of [3, 2, 1]) {
    if (words.length < size) continue;
    const known = knownPlace(words.slice(-size).join(" "));
    if (known) return known;
  }
  let latest: { index: number; place: string } | null = null;
  for (const place of PLACES) {
    const match = address.match(new RegExp(`\\b${place.replace(/\s+/g, "\\s+")}\\b`, "i"));
    if (match && match.index != null && (!latest || match.index > latest.index)) latest = { index: match.index, place: titleCase(place) };
  }
  if (latest) return latest.place;
  const last = words[words.length - 1];
  if (last && !STREET_SUFFIX.test(last) && last.length > 2) return titleCase(last);
  return "Unspecified";
}

export function extractFileNumbers(...parts: string[]): string[] {
  const text = parts.filter(Boolean).join("\n");
  const found = new Map<string, string>();
  const patterns = [/\bAK\s?(?!99[5-9]\d{2}\b)\d{4,6}\b/gi, /\b[1-4][A-Z]{2}-\d{2}-\d{3,6}(?:[A-Z]{1,3})?\b/g];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const value = match[0].toUpperCase().replace(/\s+/g, "");
      found.set(value, value);
    }
  }
  return [...found.values()];
}

function saleTime(notes: string, notice: string): string | null {
  const preferred = notes.match(/\b(\d{1,2}:\d{2}\s*[AP]\.?M\.?)\b/i) ?? notice.match(/\b(\d{1,2}:\d{2}\s*[AP]\.?M\.?)\b/i);
  if (!preferred) return null;
  return preferred[1].replace(/\./g, "").replace(/\s+/g, " ").toUpperCase();
}

function firstUrl(values: string[]): string | null {
  for (const value of values) {
    const match = value.match(/https?:\/\/[^\s)]+/i);
    if (match) return match[0];
  }
  return null;
}

function headerIndex(headers: string[], candidates: string[], fallback: number): number {
  const normalized = headers.map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  for (const candidate of candidates) {
    const want = candidate.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const index = normalized.indexOf(want);
    if (index >= 0) return index;
  }
  return fallback;
}

function slugify(address: string, sheetRow: number): string {
  const slug = addressKey(address).replace(/\s+/g, "-").replace(/^-|-$/g, "").slice(0, 72);
  return slug || `row-${sheetRow}`;
}

function assignIds(records: AuctionRecord[], prefix: string): AuctionRecord[] {
  const seen = new Map<string, number>();
  return records.map((record) => {
    const base = `${prefix}-${slugify(record.address, record.sheetRow)}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { ...record, id: count === 0 ? base : `${base}-${record.sheetRow}` };
  });
}

export function parseAuctionSheet(csv: string, source: AuctionSource, sheet?: { gid?: string; title?: string }): AuctionRecord[] {
  const table = parseCsv(csv);
  if (table.length === 0) return [];
  const headers = table[0];
  const addressIndex = !headers[0]?.trim() || /^address$/i.test(headers[0].trim()) ? 0 : headerIndex(headers, ["address"], 0);
  const columns = {
    locationListing: headerIndex(headers, ["location listing"], 1),
    priority: headerIndex(headers, ["priority"], 2),
    nextAuction: headerIndex(headers, ["next auction date"], 3),
    price: headerIndex(headers, ["price owed", "price / owed"], 4),
    resale: headerIndex(headers, ["est resale value", "est resale"], 5),
    layout: headerIndex(headers, ["sf bd ba", "sf, bd. ba"], 6),
    sqft: headerIndex(headers, ["sf"], 7),
    year: headerIndex(headers, ["year built"], 8),
    listingLocation: headerIndex(headers, ["listing location"], 9),
    owner: headerIndex(headers, ["owner"], 10),
    trustee: headerIndex(headers, ["trustee"], 11),
    lot: headerIndex(headers, ["lot block and plat"], 12),
    notice: headerIndex(headers, ["full dnr listing"], 13),
    status: headerIndex(headers, ["status"], 14),
    quickNotes: headerIndex(headers, ["quick notes"], 15),
    stage: headerIndex(headers, ["stage"], 16),
    datesSeen: headerIndex(headers, ["auction dates seen"], 17),
    times: headerIndex(headers, ["times appeared"], 18),
    scottNotes: headerIndex(headers, ["scott notes"], 19),
  };
  const cell = (row: string[], index: number, preserve = false) => {
    const value = row[index] ?? "";
    return preserve ? value.replace(/^\s+|\s+$/g, "") : value.trim();
  };
  const sourceLabel = source === "upcoming" ? "Upcoming" : "Library";
  const sheetTitle = sheet?.title || (source === "upcoming" ? UPCOMING_TITLE : LIBRARY_TITLE);
  const sheetGid = sheet?.gid || (source === "upcoming" ? UPCOMING_GID : LIBRARY_GID);
  const records: AuctionRecord[] = [];

  table.slice(1).forEach((row, index) => {
    const sheetRow = index + 2;
    const address = cell(row, addressIndex).replace(/^:\s*/, "").trim();
    const priority = cell(row, columns.priority);
    if (!address) return;
    if (address.toLowerCase() === "address" && priority.toLowerCase() === "priority") return;
    const layout = cell(row, columns.layout);
    const quickNotes = cell(row, columns.quickNotes);
    const fullNotice = cell(row, columns.notice, true);
    const locationListing = cell(row, columns.locationListing);
    const listingLocation = cell(row, columns.listingLocation);
    const status = cell(row, columns.status);
    const beds = layout.match(/(\d+(?:\.\d+)?)\s*bed/i);
    const baths = layout.match(/(\d+(?:\.\d+)?)\s*bath/i);
    const year = parseLooseNumber(cell(row, columns.year));
    const sqft = parseLooseNumber(cell(row, columns.sqft));
    const owner = cell(row, columns.owner);
    const trustee = cell(row, columns.trustee);
    const scottNotes = cell(row, columns.scottNotes);
    const stage = cell(row, columns.stage);
    const nextAuctionRaw = cell(row, columns.nextAuction);
    records.push({
      id: "",
      source,
      sourceLabel,
      sheetTitle,
      sheetGid,
      sheetRow,
      address,
      addressKey: addressKey(address),
      locationListing,
      listingUrl: firstUrl([locationListing, listingLocation]),
      priority,
      priorityFlagged: Boolean(priority) && priority.toLowerCase() !== "priority",
      nextAuctionDate: parseDate(nextAuctionRaw),
      nextAuctionRaw,
      saleTime: saleTime(quickNotes, fullNotice),
      priceOwed: parseLooseNumber(cell(row, columns.price)),
      priceOwedRaw: cell(row, columns.price),
      estResale: parseLooseNumber(cell(row, columns.resale)),
      estResaleRaw: cell(row, columns.resale),
      layout,
      beds: beds ? Number(beds[1]) : null,
      baths: baths ? Number(baths[1]) : null,
      sqft: sqft != null && sqft > 0 ? sqft : null,
      yearBuilt: year != null && year >= 1850 && year <= 2035 ? Math.round(year) : null,
      listingLocation,
      owner,
      trustee,
      trusteeKey: trustee.toLowerCase().replace(/\s+/g, " ").trim(),
      lotBlockPlat: cell(row, columns.lot),
      fullNotice,
      status,
      statusKind: statusKind(status),
      quickNotes,
      stage,
      auctionDatesSeen: cell(row, columns.datesSeen),
      timesAppeared: cell(row, columns.times),
      scottNotes,
      fileNumbers: extractFileNumbers(address, listingLocation, fullNotice, quickNotes, scottNotes, status, stage, locationListing),
      city: cityFromAddress(address),
    });
  });

  return assignIds(records, source === "upcoming" ? "u" : "l");
}

export type DeskLists = { library: AuctionRecord[]; upcoming: AuctionRecord[] };

/** One sale per address + date. The Upcoming auctions tab wins when both tabs list it. */
export function auctionOccurrences({ library, upcoming }: DeskLists): AuctionRecord[] {
  const occurrences = new Map<string, AuctionRecord>();
  for (const record of library) {
    if (!record.nextAuctionDate || !record.addressKey) continue;
    occurrences.set(`${record.addressKey}|${record.nextAuctionDate}`, record);
  }
  for (const record of upcoming) {
    if (!record.nextAuctionDate || !record.addressKey) continue;
    occurrences.set(`${record.addressKey}|${record.nextAuctionDate}`, record);
  }
  return [...occurrences.values()].sort(compareAuctionDate);
}

export type DocketSection = "today" | "upcoming" | "past";

/** Sold and canceled leave the active docket even if the sheet date is still in the future. */
export function docketSection(record: AuctionRecord, today: string): DocketSection {
  const status = deskStatus(record);
  if (status === "sold" || status === "canceled") return "past";
  if (!record.nextAuctionDate || record.nextAuctionDate < today) return "past";
  if (record.nextAuctionDate === today) return "today";
  return "upcoming";
}

export function partitionDocket(records: AuctionRecord[], today: string, sort: "date" | "price" | "resale" = "date", dir: "asc" | "desc" = "asc") {
  const todayRows: AuctionRecord[] = [];
  const upcoming: AuctionRecord[] = [];
  const past: AuctionRecord[] = [];
  for (const record of records) {
    const section = docketSection(record, today);
    if (section === "today") todayRows.push(record);
    else if (section === "upcoming") upcoming.push(record);
    else past.push(record);
  }
  const byAddress = (a: AuctionRecord, b: AuctionRecord) => a.address.localeCompare(b.address);
  todayRows.sort((a, b) => (a.saleTime ?? "").localeCompare(b.saleTime ?? "") || byAddress(a, b));
  upcoming.sort((a, b) => (a.nextAuctionDate ?? "").localeCompare(b.nextAuctionDate ?? "") || byAddress(a, b));
  if (sort === "date" && dir === "desc") upcoming.reverse();
  past.sort((a, b) => {
    if (a.nextAuctionDate && b.nextAuctionDate && a.nextAuctionDate !== b.nextAuctionDate) return b.nextAuctionDate.localeCompare(a.nextAuctionDate);
    if (a.nextAuctionDate && !b.nextAuctionDate) return -1;
    if (!a.nextAuctionDate && b.nextAuctionDate) return 1;
    return byAddress(a, b);
  });
  if (sort === "date") return { today: todayRows, upcoming, past };
  const factor = dir === "desc" ? -1 : 1;
  const amount = (record: AuctionRecord) => sort === "price" ? record.priceOwed : record.estResale;
  const byMoney = (rows: AuctionRecord[]) => [...rows].sort((a, b) => {
    const left = amount(a);
    const right = amount(b);
    if (left == null && right == null) return byAddress(a, b);
    if (left == null) return 1;
    if (right == null) return -1;
    return (left - right) * factor || byAddress(a, b);
  });
  return { today: byMoney(todayRows), upcoming: byMoney(upcoming), past: byMoney(past) };
}

export function postponeRecord(record: AuctionRecord, nextAuctionDate: string, note: string, stamp: string): AuctionRecord {
  const previous = record.nextAuctionRaw || (record.nextAuctionDate ? formatSheetDate(record.nextAuctionDate) : "");
  const seen = new Set(record.auctionDatesSeen.split(",").map((part) => part.trim()).filter(Boolean));
  if (previous) seen.add(previous);
  seen.add(formatSheetDate(nextAuctionDate));
  const line = `[${stamp} AK] Postponed${previous ? ` from ${previous}` : ""} to ${formatSheetDate(nextAuctionDate)}.${note ? ` ${note}` : ""}`;
  return {
    ...record,
    nextAuctionDate,
    nextAuctionRaw: formatSheetDate(nextAuctionDate),
    status: "Postponed",
    statusKind: "postponed",
    auctionDatesSeen: [...seen].join(", "),
    scottNotes: record.scottNotes ? `${record.scottNotes}\n${line}` : line,
  };
}

export function slimRecord(record: AuctionRecord): AuctionRecord {
  return { ...record, fullNotice: "" };
}

export function compareAuctionDate(a: AuctionRecord, b: AuctionRecord): number {
  if (a.nextAuctionDate && b.nextAuctionDate && a.nextAuctionDate !== b.nextAuctionDate) return a.nextAuctionDate.localeCompare(b.nextAuctionDate);
  if (a.nextAuctionDate && !b.nextAuctionDate) return -1;
  if (!a.nextAuctionDate && b.nextAuctionDate) return 1;
  return a.address.localeCompare(b.address);
}

export type DeskSummary = {
  next7: number;
  next30: number;
  highPriority: number;
  totalTracked: number;
};

export function summarize(lists: DeskLists, today: string): DeskSummary {
  const occurrences = auctionOccurrences(lists);
  const inWindow = (days: number) => occurrences.filter((record) => {
    if (!record.nextAuctionDate) return false;
    const delta = daysBetween(today, record.nextAuctionDate);
    return delta >= 0 && delta <= days;
  }).length;
  const tracked = new Set<string>();
  const priority = new Set<string>();
  for (const record of [...lists.library, ...lists.upcoming]) {
    if (!record.addressKey) continue;
    tracked.add(record.addressKey);
    if (record.priorityFlagged) priority.add(record.addressKey);
  }
  return { next7: inWindow(7), next30: inWindow(30), highPriority: priority.size, totalTracked: tracked.size };
}

export function recordMatchesQuery(record: AuctionRecord, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    record.address, record.owner, record.trustee, record.fileNumbers.join(" "), record.quickNotes,
    record.scottNotes, record.status, record.stage, record.city, record.lotBlockPlat, record.listingLocation,
    record.priority, record.locationListing,
  ].join("\n").toLowerCase();
  if (haystack.includes(needle)) return true;
  return needle.length >= 4 && record.fullNotice.toLowerCase().includes(needle);
}

export type PropertyQuery = {
  view: AuctionSource;
  q: string;
  status: string;
  priority: string;
  city: string;
  trustee: string;
  from: string;
  to: string;
  sort: "date" | "price" | "resale";
  dir: "asc" | "desc";
};

export function readPropertyQuery(params: Record<string, string | undefined>): PropertyQuery {
  const sort = params.sort === "price" || params.sort === "resale" ? params.sort : "date";
  return {
    view: params.view === "library" ? "library" : "upcoming",
    q: (params.q ?? "").trim(),
    status: params.status === "cancelled" ? "canceled" : (params.status ?? "all"),
    priority: params.priority ?? "all",
    city: params.city ?? "all",
    trustee: params.trustee ?? "all",
    from: /^\d{4}-\d{2}-\d{2}$/.test(params.from ?? "") ? params.from ?? "" : "",
    to: /^\d{4}-\d{2}-\d{2}$/.test(params.to ?? "") ? params.to ?? "" : "",
    sort,
    dir: params.dir === "desc" ? "desc" : "asc",
  };
}

export function filterRecords(records: AuctionRecord[], query: PropertyQuery): AuctionRecord[] {
  const filtered = records.filter((record) => {
    if (!recordMatchesQuery(record, query.q)) return false;
    if (query.status !== "all" && deskStatus(record) !== query.status) return false;
    if (query.priority === "flagged" && !record.priorityFlagged) return false;
    if (query.priority === "unflagged" && record.priorityFlagged) return false;
    if (query.priority.startsWith("raw:") && record.priority !== query.priority.slice(4)) return false;
    if (query.city !== "all" && record.city !== query.city) return false;
    if (query.trustee !== "all" && record.trusteeKey !== query.trustee) return false;
    if ((query.from || query.to) && !record.nextAuctionDate) return false;
    if (query.from && record.nextAuctionDate && record.nextAuctionDate < query.from) return false;
    if (query.to && record.nextAuctionDate && record.nextAuctionDate > query.to) return false;
    return true;
  });
  const direction = query.dir === "desc" ? -1 : 1;
  return filtered.sort((a, b) => {
    const value = (record: AuctionRecord) => {
      if (query.sort === "price") return record.priceOwed;
      if (query.sort === "resale") return record.estResale;
      return null;
    };
    if (query.sort === "date") {
      if (!a.nextAuctionDate || !b.nextAuctionDate) return compareAuctionDate(a, b);
      return compareAuctionDate(a, b) * direction;
    }
    const left = value(a);
    const right = value(b);
    if (left == null && right == null) return a.address.localeCompare(b.address);
    if (left == null) return 1;
    if (right == null) return -1;
    if (left !== right) return (left - right) * direction;
    return a.address.localeCompare(b.address);
  });
}

export function uniqueCities(records: AuctionRecord[]): string[] {
  return [...new Set(records.map((record) => record.city))].sort((a, b) => a.localeCompare(b));
}

export function uniqueTrustees(records: AuctionRecord[]): Array<{ key: string; label: string }> {
  const labels = new Map<string, string>();
  for (const record of records) {
    if (!record.trusteeKey) continue;
    const current = labels.get(record.trusteeKey);
    if (!current || record.trustee.length > current.length) labels.set(record.trusteeKey, record.trustee);
  }
  return [...labels.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function uniquePriorities(records: AuctionRecord[]): string[] {
  return [...new Set(records.map((record) => record.priority).filter((priority) => priority && priority.length <= 48))].sort((a, b) => a.localeCompare(b));
}

export function toPublicRecord(record: AuctionRecord, includeNotice = false) {
  return {
    id: record.id,
    source: record.source,
    sourceLabel: record.sourceLabel,
    sheetRow: record.sheetRow,
    address: record.address,
    city: record.city,
    locationListing: record.locationListing,
    listingUrl: record.listingUrl,
    priority: record.priority,
    priorityFlagged: record.priorityFlagged,
    nextAuctionDate: record.nextAuctionDate,
    nextAuctionRaw: record.nextAuctionRaw,
    saleTime: record.saleTime,
    priceOwed: record.priceOwed,
    estResale: record.estResale,
    layout: record.layout,
    beds: record.beds,
    baths: record.baths,
    sqft: record.sqft,
    yearBuilt: record.yearBuilt,
    listingLocation: record.listingLocation,
    owner: record.owner,
    trustee: record.trustee,
    lotBlockPlat: record.lotBlockPlat,
    status: record.status,
    statusKind: record.statusKind,
    quickNotes: record.quickNotes,
    stage: record.stage,
    auctionDatesSeen: record.auctionDatesSeen,
    timesAppeared: record.timesAppeared,
    scottNotes: record.scottNotes,
    fileNumbers: record.fileNumbers,
    hasNotice: Boolean(record.fullNotice),
    fullNotice: includeNotice ? record.fullNotice : undefined,
  };
}

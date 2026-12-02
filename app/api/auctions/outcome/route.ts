import { revalidateTag } from "next/cache";
import { AUCTION_TAG, findRecord, findRecordsByAddress, getAuctionDesk } from "@/lib/auctions";
import { normalizeOutcome, writeAuctionOutcome, writePostponement } from "@/lib/google-sheets";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ ok: false, error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "The outcome was not valid JSON." }, { status: 400 });
  }
  const outcome = normalizeOutcome(body);
  const id = body && typeof body === "object" && "id" in body ? String((body as { id?: unknown }).id ?? "") : "";
  if (!outcome || !id) return Response.json({ ok: false, error: "Choose an outcome before saving." }, { status: 400 });
  const snapshot = await getAuctionDesk();
  const record = findRecord(snapshot, id);
  if (!record) return Response.json({ ok: false, error: "That property is not on the current sheet." }, { status: 404 });
  try {
    if (outcome.outcome === "Postponed" && outcome.postponedTo) {
      const matches = findRecordsByAddress(snapshot, record.addressKey);
      const result = await writePostponement(matches.length ? matches : [record], outcome.postponedTo, outcome.notes, snapshot.sheetId);
      if (!result.sourceUpdated) return Response.json({ ok: false, ...result }, { status: result.configured ? 502 : 409 });
      return Response.json({ ok: true, ...result });
    }
    const result = await writeAuctionOutcome(record, outcome, snapshot.sheetId);
    if (result.written) revalidateTag(AUCTION_TAG, { expire: 0 });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google Sheets write failed.";
    return Response.json({ ok: false, configured: true, written: false, sourceUpdated: false, message }, { status: 502 });
  }
}

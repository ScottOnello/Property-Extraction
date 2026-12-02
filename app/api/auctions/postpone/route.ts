import { findRecordsByAddress, getAuctionDesk } from "@/lib/auctions";
import { writePostponement } from "@/lib/google-sheets";
import { parseDate } from "@/lib/auction-model";
import { alaskaToday } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ ok: false, error: "Forbidden." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "The postponement was not valid JSON." }, { status: 400 });
  }
  const payload = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const addressKey = String(payload.addressKey ?? "").trim();
  const nextAuctionDate = parseDate(String(payload.nextAuctionDate ?? ""));
  const note = String(payload.note ?? "").trim().slice(0, 500);
  if (!addressKey || !nextAuctionDate) return Response.json({ ok: false, error: "Choose a new auction date." }, { status: 400 });
  if (nextAuctionDate <= alaskaToday()) return Response.json({ ok: false, error: "Pick a date after today in Alaska." }, { status: 400 });
  const snapshot = await getAuctionDesk();
  const records = findRecordsByAddress(snapshot, addressKey);
  if (!records.length) return Response.json({ ok: false, configured: true, written: false, sourceUpdated: false, message: "That address is not on the current sheet." }, { status: 404 });
  try {
    const result = await writePostponement(records, nextAuctionDate, note, snapshot.sheetId);
    if (!result.sourceUpdated) return Response.json({ ok: false, ...result }, { status: result.configured ? 502 : 409 });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google Sheets write failed.";
    return Response.json({
      ok: false,
      configured: true,
      written: false,
      sourceUpdated: false,
      message: `Saved on this phone. The sheet update failed: ${message}`,
    }, { status: 502 });
  }
}

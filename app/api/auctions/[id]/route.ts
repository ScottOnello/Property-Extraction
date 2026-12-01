import { findRecord, getAuctionDesk } from "@/lib/auctions";
import { toPublicRecord } from "@/lib/auction-model";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const snapshot = await getAuctionDesk();
  const record = findRecord(snapshot, id);
  if (!record) return Response.json({ ok: false, error: "Property not found." }, { status: 404 });
  return Response.json({ ok: true, warning: snapshot.warning, fetchedAt: snapshot.fetchedAt, property: toPublicRecord(record, true) });
}

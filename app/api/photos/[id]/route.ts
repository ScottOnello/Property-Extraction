import { findRecord, getAuctionDesk } from "@/lib/auctions";
import { resolvePhoto, toPublicPhoto } from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const record = findRecord(await getAuctionDesk(), id);
  if (!record) return Response.json({ ok: false, error: "Property not found." }, { status: 404 });
  const photo = toPublicPhoto(await resolvePhoto(record.address), record.id);
  return Response.json({ ok: true, address: record.address, ...photo }, {
    headers: { "Cache-Control": "private, max-age=300" },
  });
}

import { getAuctionDesk } from "@/lib/auctions";
import { toPublicRecord } from "@/lib/auction-model";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const includeNotice = new URL(request.url).searchParams.get("notice") === "1";
  const snapshot = await getAuctionDesk();
  return Response.json({
    ok: snapshot.ok,
    warning: snapshot.warning,
    fetchedAt: snapshot.fetchedAt,
    sheetId: snapshot.sheetId,
    upcoming: snapshot.upcoming.map((record) => toPublicRecord(record, includeNotice)),
    library: snapshot.library.map((record) => toPublicRecord(record, includeNotice)),
  });
}

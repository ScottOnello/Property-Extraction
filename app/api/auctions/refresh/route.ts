import { revalidateTag } from "next/cache";
import { AUCTION_TAG, loadAuctionDesk } from "@/lib/auctions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ ok: false, error: "Forbidden." }, { status: 403 });
  revalidateTag(AUCTION_TAG, { expire: 0 });
  const snapshot = await loadAuctionDesk(true);
  return Response.json({
    ok: snapshot.ok,
    warning: snapshot.warning,
    fetchedAt: snapshot.fetchedAt,
    upcoming: snapshot.upcoming.length,
    library: snapshot.library.length,
    past: snapshot.past.length,
    sold: snapshot.sold.length,
    strong: snapshot.strong.length,
    holdings: snapshot.holdings.length,
  });
}

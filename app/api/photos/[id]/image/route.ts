import { findRecord, getAuctionDesk } from "@/lib/auctions";
import { photoNeedsProxy, resolvePhoto } from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const record = findRecord(await getAuctionDesk(), id);
  if (!record) return new Response("Property not found.", { status: 404 });
  const photo = await resolvePhoto(record.address);
  if (!photo.imageUrl) return new Response("No photo.", { status: 404 });
  if (!photo.imageUrl.startsWith("https://")) return new Response("No photo.", { status: 404 });
  if (photoNeedsProxy(photo.imageUrl)) {
    const upstream = await fetch(photo.imageUrl, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!upstream.ok) return new Response("Photo unavailable.", { status: 502 });
    const type = upstream.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return new Response("Photo unavailable.", { status: 502 });
    const bytes = await upstream.arrayBuffer();
    if (bytes.byteLength > 5_000_000) return new Response("Photo unavailable.", { status: 502 });
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=86400",
      },
    });
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: photo.imageUrl,
      "Cache-Control": "private, max-age=86400",
    },
  });
}

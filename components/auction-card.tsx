"use client";

import Link from "next/link";
import type { AuctionRecord } from "@/lib/auction-model";
import { formatMoney, formatShortDate, relativeDay } from "@/lib/format";
import { LocalBadge } from "./outcome-context";
import { PostponeButton } from "./postpone-button";
import { useLiveRecord } from "./postpone-context";
import { StatusPill } from "./status-pill";

export function AuctionCard({ record, today, showSource = false }: { record: AuctionRecord; today: string; showSource?: boolean }) {
  const live = useLiveRecord(record);
  const when = live.nextAuctionDate ? `${formatShortDate(live.nextAuctionDate)} · ${relativeDay(live.nextAuctionDate, today)}` : "No auction date";
  return (
    <article className={live.nextAuctionDate === today ? "auction-card is-today" : "auction-card"}>
      <Link href={`/properties/${live.id}`} className="card-body">
        <div className="card-top">
          <p className="card-kicker">{live.city}</p>
          <StatusPill record={live} />
        </div>
        <h3>{live.address}</h3>
        <p className="card-when">{when}{live.saleTime ? ` · ${live.saleTime}` : ""}</p>
        <p className="card-money"><span>Owed {formatMoney(live.priceOwed)}</span><span>Resale {formatMoney(live.estResale)}</span></p>
        <p className="card-meta">{live.trustee || "Trustee not listed"} · {live.owner || "Owner not listed"}</p>
        {live.listingLocation && live.listingLocation.length <= 160 ? <p className="card-place">{live.listingLocation}</p> : null}
        <div className="card-flags">
          {showSource ? <span className="pill pill-source">{live.sourceLabel}</span> : null}
          {live.priorityFlagged ? <span className="pill pill-priority">{live.priority}</span> : null}
          {live.fileNumbers.slice(0, 2).map((fileNumber) => <span className="pill" key={fileNumber}>{fileNumber}</span>)}
          <LocalBadge id={live.id} />
        </div>
      </Link>
      <PostponeButton record={record} />
    </article>
  );
}

import Link from "next/link";
import type { AuctionRecord } from "@/lib/auction-model";
import { formatMoney, formatShortDate, relativeDay } from "@/lib/format";
import { LocalBadge } from "./outcome-context";
import { StatusPill } from "./status-pill";

export function AuctionCard({ record, today, showSource = false }: { record: AuctionRecord; today: string; showSource?: boolean }) {
  const when = record.nextAuctionDate ? `${formatShortDate(record.nextAuctionDate)} · ${relativeDay(record.nextAuctionDate, today)}` : "No auction date";
  return (
    <Link href={`/properties/${record.id}`} className={record.nextAuctionDate === today ? "auction-card is-today" : "auction-card"}>
      <div className="card-top">
        <p className="card-kicker">{record.city}</p>
        <StatusPill record={record} />
      </div>
      <h3>{record.address}</h3>
      <p className="card-when">{when}{record.saleTime ? ` · ${record.saleTime}` : ""}</p>
      <p className="card-money"><span>Owed {formatMoney(record.priceOwed)}</span><span>Resale {formatMoney(record.estResale)}</span></p>
      <p className="card-meta">{record.trustee || "Trustee not listed"} · {record.owner || "Owner not listed"}</p>
      {record.listingLocation ? <p className="card-place">{record.listingLocation}</p> : null}
      <div className="card-flags">
        {showSource ? <span className="pill pill-source">{record.sourceLabel}</span> : null}
        {record.priorityFlagged ? <span className="pill pill-priority">{record.priority}</span> : null}
        {record.fileNumbers.slice(0, 2).map((fileNumber) => <span className="pill" key={fileNumber}>{fileNumber}</span>)}
        <LocalBadge id={record.id} />
      </div>
    </Link>
  );
}

"use client";

import type { AuctionRecord } from "@/lib/auction-model";
import { formatWeekdayDate, relativeDay } from "@/lib/format";
import { LocalBadge } from "./outcome-context";
import { PostponeButton } from "./postpone-button";
import { useLiveRecord } from "./postpone-context";
import { StatusPill } from "./status-pill";

export function PropertySchedule({ record, today }: { record: AuctionRecord; today: string }) {
  const live = useLiveRecord(record);
  const when = live.nextAuctionDate
    ? `${formatWeekdayDate(live.nextAuctionDate)} · ${relativeDay(live.nextAuctionDate, today)}${live.saleTime ? ` · ${live.saleTime}` : ""}`
    : live.nextAuctionRaw || "No next auction date";
  return (
    <>
      <div className="title-pills">
        <StatusPill record={live} />
        <LocalBadge id={live.id} />
        {live.dealType ? <span className="pill pill-source">{live.dealType}</span> : null}
        {live.priorityFlagged ? <span className="pill pill-priority">{live.priority}</span> : null}
        {live.fileNumbers.map((fileNumber) => <span className="pill" key={fileNumber}>{fileNumber}</span>)}
      </div>
      <p className="sale-date">{when}</p>
      <PostponeButton record={record} prominent />
      {live.auctionDatesSeen ? <p className="card-meta">Auction dates seen: {live.auctionDatesSeen}</p> : null}
    </>
  );
}

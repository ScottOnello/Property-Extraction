"use client";

import Link from "next/link";
import { deskStatus, partitionDocket, type AuctionRecord, type PropertyQuery } from "@/lib/auction-model";
import { formatMoney, formatShortDate } from "@/lib/format";
import { AuctionCard } from "./auction-card";
import { EarthLinks } from "./earth-links";
import { LocalBadge } from "./outcome-context";
import { PostponeButton } from "./postpone-button";
import { PropertyPhoto } from "./property-photo";
import { usePostpone, mergeRecord } from "./postpone-context";
import { StatusPill } from "./status-pill";

export function DocketList({
  records,
  today,
  query,
  showSource = false,
  showTable = false,
  showEmptyToday = true,
  upcomingOnlyThrough,
}: {
  records: AuctionRecord[];
  today: string;
  query?: Pick<PropertyQuery, "status" | "from" | "to" | "sort" | "dir">;
  showSource?: boolean;
  showTable?: boolean;
  showEmptyToday?: boolean;
  upcomingOnlyThrough?: string;
}) {
  const { items } = usePostpone();
  const merged = records.map((record) => mergeRecord(record, items)).filter((record) => {
    if (!query) return true;
    if (query.status !== "all" && deskStatus(record) !== query.status) return false;
    if ((query.from || query.to) && !record.nextAuctionDate) return false;
    if (query.from && record.nextAuctionDate && record.nextAuctionDate < query.from) return false;
    if (query.to && record.nextAuctionDate && record.nextAuctionDate > query.to) return false;
    return true;
  });
  const sections = partitionDocket(merged, today, query?.sort ?? "date", query?.dir ?? "asc");
  const upcoming = upcomingOnlyThrough
    ? sections.upcoming.filter((record) => record.nextAuctionDate && record.nextAuctionDate <= upcomingOnlyThrough)
    : sections.upcoming;
  const past = upcomingOnlyThrough ? [] : sections.past;

  return (
    <div className="stack">
      {(showEmptyToday || sections.today.length > 0) && (
        <section className="docket-today" aria-labelledby="today-title">
          <div className="section-head">
            <h2 id="today-title">Today</h2>
            <p>{sections.today.length ? `${sections.today.length} ${sections.today.length === 1 ? "sale" : "sales"} at the courthouse today.` : "Nothing is scheduled for today."}</p>
          </div>
          {sections.today.length > 0 ? <RecordViews records={sections.today} today={today} showSource={showSource} showTable={showTable} /> : null}
        </section>
      )}
      {upcoming.length > 0 ? (
        <section className="stack" aria-labelledby="upcoming-title">
          <div className="section-head">
            <h2 id="upcoming-title">Upcoming</h2>
            <p>Soonest auction date first.</p>
          </div>
          <RecordViews records={upcoming} today={today} showSource={showSource} showTable={showTable} />
        </section>
      ) : null}
      {past.length > 0 ? (
        <section className="stack docket-past" aria-labelledby="past-title">
          <div className="section-head">
            <h2 id="past-title">Past / archived</h2>
            <p>Earlier dates, sold, and canceled. Newest past date first.</p>
          </div>
          <RecordViews records={past} today={today} showSource={showSource} showTable={showTable} />
        </section>
      ) : null}
      {sections.today.length + upcoming.length + past.length === 0 ? <p className="empty">No rows match these filters.</p> : null}
    </div>
  );
}

function RecordViews({ records, today, showSource, showTable }: { records: AuctionRecord[]; today: string; showSource: boolean; showTable: boolean }) {
  return (
    <>
      {showTable ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Photo</th>
                <th>Property</th>
                <th>Auction</th>
                <th>Price / owed</th>
                <th>Est. resale</th>
                <th>Status</th>
                <th>Trustee</th>
                <th>Postpone</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className={record.nextAuctionDate === today ? "is-today-row" : undefined}>
                  <td className="photo-cell"><PropertyPhoto id={record.id} address={record.address} variant="row" /></td>
                  <td>
                    <Link className="property-link" href={`/properties/${record.id}`}>{record.address}</Link>
                    <small>{[record.city, showSource ? record.sourceLabel : "", record.owner].filter(Boolean).join(" · ")}</small>
                    <span className="table-flags"><LocalBadge id={record.id} />{record.priorityFlagged ? <em>{record.priority}</em> : null}</span>
                    <EarthLinks address={record.address} compact />
                  </td>
                  <td>{record.nextAuctionDate ? formatShortDate(record.nextAuctionDate) : "—"}{record.saleTime ? <small>{record.saleTime}</small> : null}</td>
                  <td>{formatMoney(record.priceOwed)}</td>
                  <td>{formatMoney(record.estResale)}</td>
                  <td><StatusPill record={record} /></td>
                  <td>{record.trustee || "—"}</td>
                  <td><PostponeButton record={record} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className={showTable ? "card-list mobile-results" : "card-list"}>
        {records.map((record) => <AuctionCard key={record.id} record={record} today={today} showSource={showSource} />)}
      </div>
    </>
  );
}

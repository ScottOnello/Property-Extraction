"use client";

import Link from "next/link";
import type { AuctionRecord } from "@/lib/auction-model";
import { formatMonthYear, formatWeekdayDate, monthGrid, queryHref } from "@/lib/format";
import { AuctionCard } from "./auction-card";
import { mergeRecord, usePostpone } from "./postpone-context";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CalendarBoard({ sales, month, today, selected }: { sales: AuctionRecord[]; month: string; today: string; selected: string }) {
  const { items } = usePostpone();
  const live = sales.map((record) => mergeRecord(record, items)).filter((record) => record.nextAuctionDate?.startsWith(month));
  const byDay = new Map<string, AuctionRecord[]>();
  for (const record of live) {
    const key = record.nextAuctionDate ?? "";
    byDay.set(key, [...(byDay.get(key) ?? []), record]);
  }
  const dates = [...byDay.keys()].sort((a, b) => {
    const left = a === today ? 0 : a < today ? 2 : 1;
    const right = b === today ? 0 : b < today ? 2 : 1;
    if (left !== right) return left - right;
    return left === 2 ? b.localeCompare(a) : a.localeCompare(b);
  });

  return (
    <>
      <div className="calendar-grid" role="grid" aria-label={formatMonthYear(month)}>
        {WEEKDAY.map((label) => <div key={label} className="dow" role="columnheader">{label}</div>)}
        {monthGrid(month).map((cell, index) => {
          if (!cell.iso || !cell.day) return <div key={`empty-${index}`} className="day day-empty" />;
          const count = byDay.get(cell.iso)?.length ?? 0;
          const only = count === 1 ? byDay.get(cell.iso)?.[0] : undefined;
          const href = only ? `/properties/${only.id}` : `${queryHref("/calendar", { month, day: cell.iso })}#day-${cell.iso}`;
          const className = ["day", cell.iso === today ? "is-today" : "", cell.iso === selected ? "is-selected" : "", count ? "has-sales" : ""].filter(Boolean).join(" ");
          return (
            <Link key={cell.iso} href={href} className={className} aria-label={`${formatWeekdayDate(cell.iso)}, ${count} ${count === 1 ? "auction" : "auctions"}`}>
              <span>{cell.day}</span>
              {count > 0 ? <em>{count}</em> : null}
            </Link>
          );
        })}
      </div>
      <section className="stack" aria-labelledby="agenda-title">
        <div className="section-head">
          <h2 id="agenda-title">Agenda</h2>
          <p>Today first, then later dates, then past sales in {formatMonthYear(month)}.</p>
        </div>
        {dates.length === 0 ? <p className="empty">No auction dates fall in this month.</p> : null}
        {dates.map((iso) => (
          <div key={iso} id={`day-${iso}`} className={iso === today ? "day-group docket-today" : iso < today ? "day-group docket-past" : iso === selected ? "day-group is-selected" : "day-group"}>
            <h3>{iso === today ? `Today · ${formatWeekdayDate(iso)}` : formatWeekdayDate(iso)}</h3>
            <div className="card-list">
              {(byDay.get(iso) ?? []).map((record) => <AuctionCard key={record.id} record={record} today={today} showSource />)}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

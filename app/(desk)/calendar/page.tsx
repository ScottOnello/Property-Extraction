import Link from "next/link";
import { auctionOccurrences } from "@/lib/auction-model";
import { getAuctionDesk } from "@/lib/auctions";
import { AuctionCard } from "@/components/auction-card";
import { Shell } from "@/components/shell";
import { alaskaToday, formatMonthYear, formatWeekdayDate, monthGrid, queryHref, shiftMonth } from "@/lib/format";

export const dynamic = "force-dynamic";

function validMonth(value: string | undefined, today: string): string {
  if (value && /^\d{4}-\d{2}$/.test(value)) {
    const month = Number(value.slice(5, 7));
    const year = Number(value.slice(0, 4));
    if (month >= 1 && month <= 12 && year >= 2000 && year <= 2100) return value;
  }
  return today.slice(0, 7);
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string }> }) {
  const params = await searchParams;
  const snapshot = await getAuctionDesk();
  const today = alaskaToday();
  const month = validMonth(params.month, today);
  const selected = params.day && params.day.startsWith(month) ? params.day : "";
  const sales = auctionOccurrences(snapshot).filter((record) => record.nextAuctionDate?.startsWith(month));
  const byDay = new Map<string, typeof sales>();
  for (const record of sales) {
    const key = record.nextAuctionDate ?? "";
    byDay.set(key, [...(byDay.get(key) ?? []), record]);
  }
  const cells = monthGrid(month);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <Shell active="calendar" fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <header className="page-head">
        <p className="kicker">Sale dates</p>
        <h1>Auction calendar</h1>
        <p className="lede">Both tabs, one pin per address and date. A day with a single sale opens that property.</p>
      </header>
      <div className="calendar-toolbar">
        <Link className="text-btn" href={queryHref("/calendar", { month: shiftMonth(month, -1) })}>Previous</Link>
        <h2>{formatMonthYear(month)}</h2>
        <Link className="text-btn" href={queryHref("/calendar", { month: shiftMonth(month, 1) })}>Next</Link>
        <Link className="text-btn" href={queryHref("/calendar", { month: today.slice(0, 7), day: today })}>Today</Link>
      </div>
      <div className="calendar-grid" role="grid" aria-label={formatMonthYear(month)}>
        {weekday.map((label) => <div key={label} className="dow" role="columnheader">{label}</div>)}
        {cells.map((cell, index) => {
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
          <p>{sales.length} sales in {formatMonthYear(month)}{selected ? `. Showing ${formatWeekdayDate(selected)}.` : "."}</p>
        </div>
        {selected && (byDay.get(selected)?.length ?? 0) === 0 ? <p className="empty">No sale on {formatWeekdayDate(selected)}.</p> : null}
        {[...byDay.entries()].map(([iso, records]) => (
          <div key={iso} id={`day-${iso}`} className={iso === selected ? "day-group is-selected" : "day-group"}>
            <h3>{formatWeekdayDate(iso)}</h3>
            <div className="card-list">
              {records.map((record) => <AuctionCard key={record.id} record={record} today={today} showSource />)}
            </div>
          </div>
        ))}
        {sales.length === 0 ? <p className="empty">No auction dates fall in this month.</p> : null}
      </section>
    </Shell>
  );
}

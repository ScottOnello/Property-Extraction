import Link from "next/link";
import { auctionOccurrences, slimRecord } from "@/lib/auction-model";
import { getAuctionDesk } from "@/lib/auctions";
import { CalendarBoard } from "@/components/calendar-board";
import { Shell } from "@/components/shell";
import { alaskaToday, formatMonthYear, queryHref, shiftMonth } from "@/lib/format";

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
  const sales = auctionOccurrences(snapshot).map(slimRecord);

  return (
    <Shell active="calendar" fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <header className="page-head">
        <p className="kicker">Sale dates</p>
        <h1>Auction calendar</h1>
        <p className="lede">Today is first in the agenda. A day with a single sale opens that property. Both tabs are included, one pin per address and date.</p>
      </header>
      <div className="calendar-toolbar">
        <Link className="text-btn" href={queryHref("/calendar", { month: shiftMonth(month, -1) })}>Previous</Link>
        <h2>{formatMonthYear(month)}</h2>
        <Link className="text-btn" href={queryHref("/calendar", { month: shiftMonth(month, 1) })}>Next</Link>
        <Link className="text-btn" href={queryHref("/calendar", { month: today.slice(0, 7), day: today })}>Today</Link>
      </div>
      <CalendarBoard sales={sales} month={month} today={today} selected={selected} />
    </Shell>
  );
}

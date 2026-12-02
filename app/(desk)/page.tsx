import Link from "next/link";
import { auctionOccurrences, recordMatchesQuery, slimRecord, summarize } from "@/lib/auction-model";
import { allRecords, getAuctionDesk } from "@/lib/auctions";
import { DocketList } from "@/components/docket-list";
import { Shell } from "@/components/shell";
import { addDays, alaskaToday, formatShortDate, queryHref } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ q?: string; focus?: string }> }) {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const focus = params.focus === "7" || params.focus === "30" ? Number(params.focus) : 14;
  const snapshot = await getAuctionDesk();
  const today = alaskaToday();
  const summary = summarize(snapshot, today);
  const everything = allRecords(snapshot);
  const matches = query ? everything.filter((record) => recordMatchesQuery(record, query)).map(slimRecord) : [];
  const sales = auctionOccurrences(snapshot).map(slimRecord);

  return (
    <Shell active="desk" query={query} fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <header className="page-head">
        <p className="kicker">Alaska foreclosure auctions</p>
        <h1>Field summary</h1>
        <p className="lede">Open this at the courthouse steps. Today is pinned first, using Alaska time. Counts use Upcoming and the Property Library, and a sale listed on both tabs is counted once.</p>
      </header>
      <p className="sheet-coverage">{everything.length} property lines across Upcoming, Library, Past/Watch, Sold, Strong deals, and Holdings. <Link href="/properties?view=all">Browse all</Link></p>
      <section className="metrics" aria-label="Summary">
        <Link href="/?focus=7"><span>Upcoming in 7 days</span><strong>{summary.next7}</strong><em>Through {formatShortDate(addDays(today, 7))}</em></Link>
        <Link href="/?focus=30"><span>Upcoming in 30 days</span><strong>{summary.next30}</strong><em>Through {formatShortDate(addDays(today, 30))}</em></Link>
        <Link href={queryHref("/properties", { view: "library", priority: "flagged" })}><span>High priority</span><strong>{summary.highPriority}</strong><em>Priority column filled</em></Link>
        <Link href={queryHref("/properties", { view: "library" })}><span>Total tracked</span><strong>{summary.totalTracked}</strong><em>Unique addresses</em></Link>
      </section>
      {query ? (
        <section className="stack" aria-labelledby="search-title">
          <div className="section-head">
            <h2 id="search-title">{matches.length} search {matches.length === 1 ? "match" : "matches"}</h2>
            <p>Address, owner, trustee, file number, and notes. <Link href="/">Clear search</Link></p>
          </div>
          {matches.length === 0 ? <p className="empty">Nothing on the property tabs matches “{query}”.</p> : <DocketList records={matches.slice(0, 40)} today={today} showSource showEmptyToday={false} />}
          {matches.length > 40 ? <p className="more"><Link href={queryHref("/properties", { view: "all", q: query })}>Show all {matches.length} properties</Link></p> : null}
        </section>
      ) : (
        <section className="stack" aria-labelledby="next-title">
          <div className="section-head">
            <h2 id="next-title">{focus === 14 ? "Next up" : `Next ${focus} days`}</h2>
            <p>{focus !== 14 ? <Link href="/">Show the next 14 days</Link> : <Link href="/calendar">Open the calendar</Link>}</p>
          </div>
          <DocketList records={sales} today={today} showSource upcomingOnlyThrough={addDays(today, focus)} />
        </section>
      )}
    </Shell>
  );
}

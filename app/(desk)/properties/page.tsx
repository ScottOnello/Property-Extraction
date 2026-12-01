import Link from "next/link";
import {
  DESK_STATUS_LABEL,
  filterRecords,
  readPropertyQuery,
  slimRecord,
  uniqueCities,
  uniquePriorities,
  uniqueTrustees,
  type PropertyQuery,
} from "@/lib/auction-model";
import { getAuctionDesk } from "@/lib/auctions";
import { DocketList } from "@/components/docket-list";
import { Shell } from "@/components/shell";
import { alaskaToday, queryHref } from "@/lib/format";

export const dynamic = "force-dynamic";

function filterParams(query: PropertyQuery, view: PropertyQuery["view"]): Record<string, string | undefined> {
  return {
    view: view === "library" ? "library" : undefined,
    q: query.q || undefined,
    status: query.status !== "all" ? query.status : undefined,
    priority: query.priority !== "all" ? query.priority : undefined,
    city: query.city !== "all" ? query.city : undefined,
    trustee: query.trustee !== "all" ? query.trustee : undefined,
    from: query.from || undefined,
    to: query.to || undefined,
    sort: query.sort !== "date" ? query.sort : undefined,
    dir: query.dir !== "asc" ? "desc" : undefined,
  };
}

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const query = readPropertyQuery(params);
  const snapshot = await getAuctionDesk();
  const today = alaskaToday();
  const source = query.view === "library" ? snapshot.library : snapshot.upcoming;
  const records = filterRecords(source, query);
  const cities = uniqueCities(source);
  const trustees = uniqueTrustees(source);
  const priorities = uniquePriorities(source);

  return (
    <Shell active="properties" query={query.q} fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <header className="page-head">
        <p className="kicker">{query.view === "library" ? "Property Library" : "Upcoming auctions"}</p>
        <h1>Properties</h1>
        <p className="lede">{records.length} of {source.length} rows. Today stays at the top, then upcoming dates, then past, sold, and canceled.</p>
      </header>
      <form className="filters" action="/properties" method="get">
        <input type="hidden" name="view" value={query.view} />
        <div className="segment" aria-label="Sheet">
          <Link className={query.view === "upcoming" ? "on" : ""} href={queryHref("/properties", filterParams(query, "upcoming"))}>Upcoming auctions</Link>
          <Link className={query.view === "library" ? "on" : ""} href={queryHref("/properties", filterParams(query, "library"))}>Property library</Link>
        </div>
        <label>Search
          <input name="q" type="search" defaultValue={query.q} placeholder="Address, owner, trustee, file #, notes" />
        </label>
        <label>Status
          <select name="status" defaultValue={query.status}>
            <option value="all">All statuses</option>
            {Object.entries(DESK_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Priority
          <select name="priority" defaultValue={query.priority}>
            <option value="all">All priorities</option>
            <option value="flagged">Priority column filled</option>
            <option value="unflagged">Priority column empty</option>
            {priorities.map((priority) => <option key={priority} value={`raw:${priority}`}>{priority}</option>)}
          </select>
        </label>
        <label>City / area
          <select name="city" defaultValue={query.city}>
            <option value="all">All areas</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
        </label>
        <label>Trustee
          <select name="trustee" defaultValue={query.trustee}>
            <option value="all">All trustees</option>
            {trustees.map((trustee) => <option key={trustee.key} value={trustee.key}>{trustee.label}</option>)}
          </select>
        </label>
        <label>From
          <input type="date" name="from" defaultValue={query.from} />
        </label>
        <label>To
          <input type="date" name="to" defaultValue={query.to} />
        </label>
        <label>Sort
          <select name="sort" defaultValue={query.sort}>
            <option value="date">Auction date</option>
            <option value="price">Price / owed</option>
            <option value="resale">Est. resale value</option>
          </select>
        </label>
        <label>Direction
          <select name="dir" defaultValue={query.dir}>
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </label>
        <div className="filter-actions">
          <button type="submit" className="primary">Apply</button>
          <Link href={query.view === "library" ? "/properties?view=library" : "/properties"}>Clear</Link>
        </div>
      </form>
      <DocketList records={records.map(slimRecord)} today={today} query={query} showTable showEmptyToday={query.view === "upcoming" && query.status === "all" && !query.from && !query.to} />
    </Shell>
  );
}

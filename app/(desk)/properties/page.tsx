import Link from "next/link";
import {
  filterRecords,
  readPropertyQuery,
  uniqueCities,
  uniquePriorities,
  uniqueTrustees,
  STATUS_LABEL,
  type PropertyQuery,
} from "@/lib/auction-model";
import { getAuctionDesk } from "@/lib/auctions";
import { AuctionCard } from "@/components/auction-card";
import { LocalBadge } from "@/components/outcome-context";
import { Shell } from "@/components/shell";
import { StatusPill } from "@/components/status-pill";
import { alaskaToday, formatMoney, formatShortDate, queryHref } from "@/lib/format";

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
        <p className="lede">{records.length} of {source.length} rows. Search covers address, owner, trustee, file number, and notes.</p>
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
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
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
      {records.length === 0 ? <p className="empty">No rows match these filters.</p> : null}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Property</th>
              <th>Auction</th>
              <th>Price / owed</th>
              <th>Est. resale</th>
              <th>Status</th>
              <th>Trustee</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>
                  <Link className="property-link" href={`/properties/${record.id}`}>{record.address}</Link>
                  <small>{record.city}{record.owner ? ` · ${record.owner}` : ""}</small>
                  <span className="table-flags"><LocalBadge id={record.id} />{record.priorityFlagged ? <em>{record.priority}</em> : null}</span>
                </td>
                <td>{record.nextAuctionDate ? formatShortDate(record.nextAuctionDate) : "—"}{record.saleTime ? <small>{record.saleTime}</small> : null}</td>
                <td>{formatMoney(record.priceOwed)}</td>
                <td>{formatMoney(record.estResale)}</td>
                <td><StatusPill record={record} /></td>
                <td>{record.trustee || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-list mobile-results">
        {records.map((record) => <AuctionCard key={record.id} record={record} today={today} />)}
      </div>
    </Shell>
  );
}

import Link from "next/link";
import {
  DESK_STATUS_LABEL,
  filterRecords,
  propertiesHref,
  PROPERTY_VIEWS,
  readPropertyQuery,
  slimRecord,
  uniqueCities,
  uniquePriorities,
  uniqueTrustees,
  type PropertyQuery,
  type PropertyView,
} from "@/lib/auction-model";
import { getAuctionDesk, recordsFor } from "@/lib/auctions";
import { DocketList } from "@/components/docket-list";
import { Shell } from "@/components/shell";
import { photoServices } from "@/lib/photos";
import { alaskaToday, queryHref } from "@/lib/format";

export const dynamic = "force-dynamic";

function filterParams(query: PropertyQuery, view: PropertyView): Record<string, string | undefined> {
  return {
    view: view === "upcoming" ? undefined : view,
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
  const source = recordsFor(snapshot, query.view);
  const records = filterRecords(source, query);
  const viewTitle = PROPERTY_VIEWS.find((item) => item.id === query.view)?.title ?? "Properties";
  const services = photoServices();
  const cities = uniqueCities(source);
  const trustees = uniqueTrustees(source);
  const priorities = uniquePriorities(source);

  return (
    <Shell active="properties" query={query.q} fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <header className="page-head">
        <p className="kicker">{viewTitle}</p>
        <h1>Properties</h1>
        <p className="lede">{records.length} of {source.length} rows. Today stays at the top, then upcoming dates, then past, sold, and canceled. Photos load as each row comes into view: Spark, then Zillow, then Google Earth.</p>
      </header>
      {!services.spark || !services.google ? (
        <p className="rule-note">
          {!services.spark ? "Spark is not configured (set SPARK_ACCESS_TOKEN or SPARK_API_TOKEN). " : ""}
          {!services.google ? "Google Maps is not configured (set Google_Maps_API), so the photo fallback stops after Zillow and the street still opens in Google Earth." : ""}
        </p>
      ) : null}
      <form className="filters" action="/properties" method="get">
        <input type="hidden" name="view" value={query.view} />
        <div className="segment" aria-label="Sheet">
          {PROPERTY_VIEWS.map((item) => (
            <Link key={item.id} className={query.view === item.id ? "on" : ""} href={queryHref("/properties", filterParams(query, item.id))}>{item.label}</Link>
          ))}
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
          <Link href={propertiesHref(query.view)}>Clear</Link>
        </div>
      </form>
      <DocketList records={records.map(slimRecord)} today={today} query={query} showTable showSource={query.view === "all"} showEmptyToday={query.view === "upcoming" && query.status === "all" && !query.from && !query.to} />
    </Shell>
  );
}

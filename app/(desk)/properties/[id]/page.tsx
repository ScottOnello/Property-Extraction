import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { propertiesHref, slimRecord } from "@/lib/auction-model";
import { findRecord, getAuctionDesk } from "@/lib/auctions";
import { DealCalculator } from "@/components/deal-calculator";
import { EarthPanel } from "@/components/earth-panel";
import { NoticePanel } from "@/components/notice-panel";
import { OutcomeRecorder } from "@/components/outcome-recorder";
import { PropertyPhoto } from "@/components/property-photo";
import { PropertySchedule } from "@/components/property-schedule";
import { Shell } from "@/components/shell";
import { formatMoney, formatNumber, formatWeekdayDate, relativeDay, alaskaToday } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const record = findRecord(await getAuctionDesk(), id);
  return { title: record?.address ?? "Property not found" };
}

function Fact({ label, value }: { label: string; value: string }) {
  const url = /^https?:\/\//i.test(value) ? value : "";
  return <div><dt>{label}</dt><dd>{url ? <a href={url} target="_blank" rel="noreferrer">{url}</a> : (value || "—")}</dd></div>;
}

export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const snapshot = await getAuctionDesk();
  const record = findRecord(snapshot, id);
  if (!record) notFound();
  const today = alaskaToday();
  const when = record.nextAuctionDate
    ? `${formatWeekdayDate(record.nextAuctionDate)} · ${relativeDay(record.nextAuctionDate, today)}${record.saleTime ? ` · ${record.saleTime}` : ""}`
    : record.nextAuctionRaw || "No next auction date";

  return (
    <Shell active="properties" fetchedAt={snapshot.fetchedAt} warning={snapshot.warning}>
      <p className="back-link"><Link href={propertiesHref(record.source)}>Back to {record.sourceLabel.toLowerCase()}</Link></p>
      <PropertyPhoto id={record.id} address={record.address} variant="detail" eager />
      <EarthPanel address={record.address} />
      <header className="page-head property-head">
        <p className="kicker">{record.city} · {record.sourceLabel} · sheet row {record.sheetRow}</p>
        <h1>{record.address}</h1>
        <PropertySchedule record={slimRecord(record)} today={today} />
        {record.listingLocation && record.listingLocation.length <= 160 ? <p className="courthouse">{record.listingLocation}</p> : null}
      </header>
      <dl className="money-strip">
        <div><dt>Price / owed</dt><dd>{formatMoney(record.priceOwed)}</dd></div>
        <div><dt>Est. resale</dt><dd>{formatMoney(record.estResale)}</dd></div>
        <div><dt>Times appeared</dt><dd>{record.timesAppeared || "—"}</dd></div>
      </dl>
      {record.listingUrl ? (
        <a className="source-link" href={record.listingUrl} target="_blank" rel="noreferrer">Open source posting</a>
      ) : (
        <p className="rule-note">No source URL in Location listing. {record.locationListing || "The listing cell is empty."}</p>
      )}
      <DealCalculator priceOwed={record.priceOwed} estResale={record.estResale} />
      <OutcomeRecorder id={record.id} address={record.address} />
      <section className="facts" aria-labelledby="facts-title">
        <h2 id="facts-title">Property facts</h2>
        <dl className="fact-grid">
          <Fact label="Address" value={record.address} />
          <Fact label="Next auction date" value={when} />
          <Fact label="Price / owed" value={record.priceOwedRaw || formatMoney(record.priceOwed)} />
          <Fact label="Est. resale value" value={record.estResaleRaw || formatMoney(record.estResale)} />
          <Fact label="Square feet" value={record.sqft ? formatNumber(record.sqft) : ""} />
          <Fact label="Beds" value={record.beds != null ? formatNumber(record.beds) : ""} />
          <Fact label="Baths" value={record.baths != null ? formatNumber(record.baths) : ""} />
          <Fact label="Year built" value={record.yearBuilt ? String(record.yearBuilt) : ""} />
          <Fact label="Layout as written" value={record.layout} />
          <Fact label="Owner" value={record.owner} />
          <Fact label="Trustee" value={record.trustee} />
          <Fact label="Lot / block / plat" value={record.lotBlockPlat} />
          <Fact label="Status" value={record.status} />
          <Fact label="Stage" value={record.stage} />
          <Fact label="Priority" value={record.priority} />
          <Fact label="Auction dates seen" value={record.auctionDatesSeen} />
          <Fact label="Times appeared" value={record.timesAppeared} />
          <Fact label="Quick notes" value={record.quickNotes} />
          <Fact label="Scott notes" value={record.scottNotes} />
          <Fact label="Listing location" value={record.listingLocation} />
          <Fact label="Location listing" value={record.locationListing} />
          {record.extras.map((fact) => <Fact key={fact.label} label={fact.label} value={fact.value} />)}
        </dl>
      </section>
      <NoticePanel text={record.fullNotice} />
    </Shell>
  );
}

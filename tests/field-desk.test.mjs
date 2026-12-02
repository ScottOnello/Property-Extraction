import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csv.ts";
import { analyzeDeal } from "../lib/deal.ts";
import { addDays, alaskaToday } from "../lib/format.ts";
import { docketSection, extractFileNumbers, parseAuctionSheet, partitionDocket, postponeRecord, propertyAddress, statusKind, summarize } from "../lib/auction-model.ts";

test("parses quoted commas and multiline notice text", () => {
  const csv = [
    ',Location listing,Priority,Next Auction Date,Price/ Owed,Est Resale value,"SF, BD. BA",SF,Year Built,Listing Location,Owner,Trustee,Lot Block and Plat,FULL DNR LISTING,Status,Quick Notes,Stage,Auction Dates Seen,Times Appeared,Scott Notes',
    '"123 Main Street, Anchorage, AK 99501",https://example.com/notice,High,12/1/2026,"$100,000.00","$250,000.00",3 bed 2 bath,1862,2004,Boney Courthouse,Ada Owner,Clear Recon,Lot 1,"NOTICE OF SALE',
    'Amount due $100,000. File AK21905.",Scheduled,Sale at 10:00 AM,Notice of Sale,12/1/2026,1,Drive by',
  ].join("\n");
  const rows = parseCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], "123 Main Street, Anchorage, AK 99501");
  assert.match(rows[1][13], /NOTICE OF SALE\nAmount due/);
  const [record] = parseAuctionSheet(csv, "library");
  assert.equal(record.address, "123 Main Street, Anchorage, AK 99501");
  assert.equal(record.city, "Anchorage");
  assert.equal(record.nextAuctionDate, "2026-12-01");
  assert.equal(record.priceOwed, 100000);
  assert.equal(record.estResale, 250000);
  assert.equal(record.beds, 3);
  assert.equal(record.baths, 2);
  assert.equal(record.fileNumbers.includes("AK21905"), true);
  assert.equal(record.fileNumbers.includes("AK99501"), false);
  assert.equal(record.priorityFlagged, true);
  assert.equal(record.saleTime, "10:00 AM");
  assert.equal(record.sheetRow, 2);
});

test("skips blank rows without shifting later sheet rows", () => {
  const csv = 'Address,Next Auction Date\n\n"10 Elm, Wasilla, AK",1/5/2027\n';
  const [record] = parseAuctionSheet(csv, "upcoming");
  assert.equal(record.sheetRow, 3);
  assert.equal(record.city, "Wasilla");
});

test("keeps trustee file numbers and ignores Alaska zip codes", () => {
  assert.deepEqual(extractFileNumbers("8149 East 3rd Avenue, Anchorage, AK 99504. File AK21905."), ["AK21905"]);
  assert.deepEqual(extractFileNumbers("Case 3PA-20-02293 at AK 99701"), ["3PA-20-02293"]);
});

test("classifies messy statuses without rewriting them", () => {
  assert.equal(statusKind("Going to Auction"), "scheduled");
  assert.equal(statusKind("Cacnelled"), "cancelled");
  assert.equal(statusKind("Back to beneficiary 5/27/25"), "btb");
  assert.equal(statusKind(""), "unspecified");
});

test("flags a hold under $100,000 and a flip at the bar", () => {
  const hold = analyzeDeal({ maxBid: 150000, rehab: 40000, closingHolding: 10000, arv: 250000, monthlyRent: 1800 });
  assert.equal(hold.flipProfit, 50000);
  assert.equal(hold.considerHold, true);
  assert.equal(hold.roi, 50000 / 200000);
  const flip = analyzeDeal({ maxBid: 100000, rehab: 0, closingHolding: 0, arv: 200000, monthlyRent: null });
  assert.equal(flip.clearsFlipBar, true);
  assert.equal(flip.considerHold, false);
  const unknown = analyzeDeal({ maxBid: 100000, rehab: 0, closingHolding: 0, arv: null, monthlyRent: null });
  assert.equal(unknown.flipProfit, null);
  assert.equal(unknown.considerHold, false);
});

test("alaska today follows America/Anchorage, not UTC", () => {
  assert.equal(alaskaToday(new Date("2026-12-01T07:00:00Z")), "2026-11-30");
  assert.equal(alaskaToday(new Date("2026-12-01T10:00:00Z")), "2026-12-01");
});

test("pins today, then future dates, and archives sold or canceled sales", () => {
  const rows = parseAuctionSheet([
    "Address,Next Auction Date,Status",
    '"1 Today St, Anchorage, AK",12/1/2026,Scheduled',
    '"2 Future St, Anchorage, AK",12/20/2026,Scheduled',
    '"3 Sooner St, Anchorage, AK",12/5/2026,Scheduled',
    '"4 Past St, Anchorage, AK",11/1/2026,Scheduled',
    '"5 Sold St, Anchorage, AK",12/8/2026,Sold',
    '"6 Canceled St, Anchorage, AK",12/9/2026,Canceled',
  ].join("\n"), "upcoming");
  const docket = partitionDocket(rows, "2026-12-01");
  assert.deepEqual(docket.today.map((row) => row.address), ["1 Today St, Anchorage, AK"]);
  assert.deepEqual(docket.upcoming.map((row) => row.address), ["3 Sooner St, Anchorage, AK", "2 Future St, Anchorage, AK"]);
  assert.deepEqual(docket.past.map((row) => row.address), ["6 Canceled St, Anchorage, AK", "5 Sold St, Anchorage, AK", "4 Past St, Anchorage, AK"]);
  assert.equal(docketSection(docket.past[0], "2026-12-01"), "past");
});

test("postpone moves the date, marks status, and keeps the old date in history", () => {
  const [row] = parseAuctionSheet('"9 Main, Wasilla, AK",12/1/2026,Scheduled,Wasilla note\n'.replace(/^/, "Address,Next Auction Date,Status,Scott Notes\n"), "upcoming");
  const next = postponeRecord(row, addDays("2026-12-01", 30), "Trustee confirmed", "Dec 1, 2026");
  assert.equal(next.nextAuctionDate, "2026-12-31");
  assert.equal(next.status, "Postponed");
  assert.match(next.auctionDatesSeen, /12\/1\/2026/);
  assert.match(next.auctionDatesSeen, /12\/31\/2026/);
  assert.match(next.scottNotes, /Trustee confirmed/);
  assert.match(next.scottNotes, /Wasilla note/);
});

test("drops non-address library rows without moving later sheet rows", () => {
  const csv = [
    "Address,Priority,Next Auction Date",
    "Buyer behavior,High,",
    ",",
    '"10 Elm, Wasilla, AK",,1/5/2027',
    "------ May NODs -----,",
    "NON-PROPERTY NOTICE — Lot 7, Naknek, AK 99633,",
  ].join("\n");
  const records = parseAuctionSheet(csv, "library");
  assert.equal(records.length, 1);
  assert.equal(records[0].address, "10 Elm, Wasilla, AK");
  assert.equal(records[0].sheetRow, 4);
  assert.equal(propertyAddress("This address was undisclosed"), null);
  assert.equal(propertyAddress("Lot 6, Block 8, Cottonwood Shores"), "Lot 6, Block 8, Cottonwood Shores");
  assert.equal(propertyAddress("CAROL L"), null);
  assert.equal(
    propertyAddress("9122 Ptarmigan Street, Bethel, AK 99559 The beneficial interest in the Deed of Trust"),
    "9122 Ptarmigan Street, Bethel, AK 99559",
  );
});

test("reads Past/Watch under its two header rows", () => {
  const csv = [
    ",,Scott,Realtor",
    "Address,,Listing Location,Next Auction Date,Realtor Value,Price/ Owed,Zillow Value,Status,Quick Notes",
    ",,,,,,,,",
    '"3941 E 9th Ave, Anchorage, AK 99508",JOC,MLS,11/1/2023,215-250,"$100,000","$286,900",Pending,File AK21905',
  ].join("\n");
  const [record] = parseAuctionSheet(csv, "past");
  assert.equal(record.sheetRow, 4);
  assert.equal(record.city, "Anchorage");
  assert.equal(record.priceOwed, 100000);
  assert.equal(record.estResale, 286900);
  assert.equal(record.extras.some((fact) => fact.label === "Channel" && fact.value === "JOC"), true);
  assert.equal(record.extras.some((fact) => fact.label === "Zillow value"), true);
  assert.equal(record.fileNumbers.includes("AK21905"), true);
  assert.equal(record.sourceLabel, "Past/Watch");
});

test("reads a strong deal and the gamble on the same sheet row", () => {
  const csv = [
    "Strong Deals,Reminder",
    "Rule,Spread",
    "Deal Type,Address,Next Auction Date,Price Owed,Est Resale Value,Estimated Spread,,Deal Type,Address,Next Auction Date,Price Owed,Est Resale Value",
    'Strong Deal,"10376 W GLACIER PEAK DR, WASILLA, AK 99623",12/2/2026,"$298,283","$431,100","$132,817",,Gamble,"2325 CASEY CUSACK LOOP, ANCHORAGE, AK 99515",12/4/2026,"$200,000","$300,000"',
  ].join("\n");
  const records = parseAuctionSheet(csv, "strong");
  assert.equal(records.length, 2);
  const strong = records.find((record) => record.dealType === "Strong Deal");
  const gamble = records.find((record) => record.dealType === "Gamble");
  assert.equal(strong.sheetRow, 4);
  assert.equal(gamble.sheetRow, 4);
  assert.equal(strong.city, "Wasilla");
  assert.equal(strong.estResale, 431100);
  assert.equal(gamble.city, "Anchorage");
  assert.equal(gamble.priceOwed, 200000);
  assert.notEqual(strong.id, gamble.id);
  assert.match(strong.id, /^g-/);
  assert.match(gamble.id, /^b-/);
});

test("summarizes the next window from deduped sale dates", () => {
  const library = parseAuctionSheet('Address,Next Auction Date,Priority\n"1 A St, Anchorage, AK",12/2/2026,High\n"2 B St, Palmer, AK",2/1/2027,\n', "library");
  const upcoming = parseAuctionSheet('Address,Next Auction Date\n"1 A St, Anchorage, AK",12/2/2026\n"3 C St, Juneau, AK",12/6/2026\n', "upcoming");
  const summary = summarize({ library, upcoming }, "2026-12-01");
  assert.equal(summary.next7, 2);
  assert.equal(summary.next30, 2);
  assert.equal(summary.highPriority, 1);
  assert.equal(summary.totalTracked, 3);
});

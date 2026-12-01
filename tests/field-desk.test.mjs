import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csv.ts";
import { analyzeDeal } from "../lib/deal.ts";
import { extractFileNumbers, parseAuctionSheet, statusKind, summarize } from "../lib/auction-model.ts";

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

test("summarizes the next window from deduped sale dates", () => {
  const library = parseAuctionSheet('Address,Next Auction Date,Priority\n"1 A St, Anchorage, AK",12/2/2026,High\n"2 B St, Palmer, AK",2/1/2027,\n', "library");
  const upcoming = parseAuctionSheet('Address,Next Auction Date\n"1 A St, Anchorage, AK",12/2/2026\n"3 C St, Juneau, AK",12/6/2026\n', "upcoming");
  const summary = summarize({ library, upcoming }, "2026-12-01");
  assert.equal(summary.next7, 2);
  assert.equal(summary.next30, 2);
  assert.equal(summary.highPriority, 1);
  assert.equal(summary.totalTracked, 3);
});

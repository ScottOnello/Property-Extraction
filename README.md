# Anchor Field Desk

Mobile-first docket for Alaska foreclosure auctions. The Next.js app reads the property tabs from a Google Sheet, lists what is coming up at the courthouse, and lets Scott record the result on his phone.

The default sheet is `1k4RcbIUuo82_XlMSwj76K_P2x4oJwmWOzxy0Q28P87s`. Override it with `GOOGLE_SHEET_ID`. The desk loads Upcoming auctions (`1580993628`), Property Library (`1836581004`), Past/Watch (`421793007`), Sold (`27250466`), Strong deals/gambles (`661612849`), and Holdings values (`684982580`). Override a gid with `GOOGLE_SHEET_UPCOMING_GID`, `GOOGLE_SHEET_LIBRARY_GID`, `GOOGLE_SHEET_PAST_GID`, `GOOGLE_SHEET_SOLD_GID`, `GOOGLE_SHEET_STRONG_GID`, or `GOOGLE_SHEET_HOLDINGS_GID`. Heat map, Temp, and empty grid tabs are skipped: Heat map is a town summary, and Temp is a working copy of the library. Each page loads the public CSV export with `cache: no-store`, so a production build does not freeze old rows. **Refresh / Sync** calls `POST /api/auctions/refresh`, which bypasses any cached export. If a tab fails, the other tabs still render and the page shows a warning.

Past/Watch and Sold use two header rows (an assignee row, then the column names). Holdings uses two as well. Strong deals/gambles uses three, and the same row can hold a Strong Deal and a Gamble side by side. Column A on Property Library has no header; it is still the address. Blank cells, section banners such as "May NODs", and non-address notes such as "Buyer behavior" are not listed. The courthouse counts on the desk stay on Upcoming and Property Library, so a past sale does not change the 7-day total. `/properties` can filter by any of those tabs, or show all of them.

Dates use `America/Anchorage`. Today is pinned at the top of the docket and the calendar agenda, upcoming dates follow soonest-first, and past, sold, and canceled rows sit in Past / archived. Statuses collapse to Scheduled, Postponed, Sold, Canceled, and Historical/Unverified. A short sheet status such as "Going to Auction" still shows as written.

## Postpone

Every listing card, the desktop table, the property page, and the outcome form’s postponed date use the same write. The new date is sent to Google Sheets as `M/D/YYYY` with `USER_ENTERED`, so the cell is a real date. Every matching row on **Property Library** and **Upcoming auctions** gets Next Auction Date, Status `Postponed`, Auction Dates Seen, Quick Notes, and Scott Notes. Other tabs are updated only when they have a Next Auction Date column. The list re-sorts from the written date, using Alaska time with today first.

If `GOOGLE_SERVICE_ACCOUNT_EMAIL` or `GOOGLE_PRIVATE_KEY` is missing, or the Sheets API returns an error, the date change is rolled back and the screen says it was not written. A failed auction-date edit is not kept in browser storage. Share the spreadsheet with the service account as an Editor. Store the private key with escaped newlines (`\n`). Do not prefix either name with `NEXT_PUBLIC_`. `SITE_PASSWORD` and `AUTH_SECRET` are still required at runtime, not at build time. The live site `https://property-extraction-six.vercel.app` picks up a merge to `main` through the existing Vercel project; date write-back works only after those two Google variables are set there.

Pages:

- `/` field summary, 7-day and 30-day counts, priority flags, tracked addresses, and the next sales
- `/calendar` month grid and a date-grouped agenda
- `/properties` every property tab, with search, status, priority, city, trustee, and date filters
- `/properties/[id]` the listing photo, Google Earth / Street View, sheet facts, the source posting, the verbatim notice, a flip-vs-hold calculator, and the outcome recorder

## Photos and Google Earth

Each property photo is resolved when the card scrolls into view, not while the page is loading. The order is strict: Spark API, then Zillow, then Google Earth. A badge names the source. Spark uses `SPARK_ACCESS_TOKEN` or `SPARK_API_TOKEN` against `https://replication.sparkapi.com`. `SPARK_API_FEED_ID` is the OAuth key that belongs with that token. Zillow has no API key here; the server tries a public address match and gives up if Zillow blocks the image. Google Earth uses `Google_Maps_API` (Vercel’s name) or `GOOGLE_MAPS_API_KEY`: Street View Static when a panorama exists, otherwise a satellite static map. The Maps key stays on the server for those images.

Enable Maps Embed API as well. The property page embeds Street View and satellite, and every card has a link to Google Earth Web and to Google Maps Street View. Outcomes saved on Past/Watch, Sold, Strong deals, or Holdings are appended to the Field Outcomes log and do not rewrite those tabs, because their columns are not the Library layout.

Search covers address, owner, trustee, file number, and notes. File numbers such as `AK21905` and `3PA-20-02293` are read from the notice and notes. The High priority count is the number of unique addresses with anything written in the Priority column. This sheet does not use High / Medium / Low labels.

Flip profit is est. resale value minus opening bid, rehab, and closing or holding costs. Blank cost fields count as zero. A missing resale value does not invent a profit. The calculator flags a hold when estimated flip profit is under $100,000.

## Auction outcomes

**Save outcome** always writes to this browser's `localStorage` (`anchor-field-desk-outcomes-v1`). A badge marks rows with a local override. **Copy summary** and **Download CSV** export those on-phone notes. **Remove from this phone** clears one row and does not change the sheet.

Server write-back runs only when both `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY` are set. Share the spreadsheet with that service account as an Editor. Put the JSON private key in `GOOGLE_PRIVATE_KEY` with escaped newlines (`\n`). Do not prefix either variable with `NEXT_PUBLIC_`.

A successful write:

1. Appends a row to a `Field Outcomes` tab (the app creates the tab and header when it can).
2. Updates the source row: Status (column O), Scott Notes (column T, appended, not replaced), and, for a postponement with a new date, Next Auction Date (column D).

The source tab is resolved from its gid, so a renamed tab still receives the update. If the log row is saved but the source row fails, the response says so. Without the service account, the outcome stays on the phone and the API explains that write-back is not configured.

`GET /api/auctions` returns both tabs without the long notice text. `GET /api/auctions/[id]` returns one property, including the verbatim notice. Existing password and email-code login still protect every route, including these APIs. `SITE_PASSWORD` and `AUTH_SECRET` are required at runtime, not at build time, which matches the current Vercel project.

```powershell
pnpm install
pnpm dev
```

```powershell
pnpm typecheck
pnpm lint
pnpm build
```

## Anchorage Fourplex Prospector

A standalone, auditable prospecting tool for Municipality of Anchorage parcels recorded with exactly four living units. The Python extractor below is unchanged. The previous fourplex web screens are replaced by Anchor Field Desk. It downloads public assessment records from the ArcGIS service behind the Municipality's Property Information map, filters by minimum ownership duration, and calculates a transparent opportunity score.

This project is intentionally separate from the auction scraper and Property Underwriter.

The password gate is unchanged: set `SITE_PASSWORD` and `AUTH_SECRET` before a private deployment. It is meant for a small team; use a full identity provider before a wider rollout. The fourplex scoring helpers in `lib/data.ts`, `lib/finance.ts`, and `lib/market.ts` remain in the repo and are no longer mounted as pages.

## What it produces

- `all_fourplexes.csv` — every current parcel returned with four living units.
- `fourplex_prospects.csv` — properties meeting the ownership-duration threshold, ranked by score.
- `owner_portfolios.csv` — normalized owner groups, fourplex counts, units, assessed value, and portfolio signals.
- `run_summary.json` — counts, source URL, retrieval timestamp, cutoff date, and scoring version.
- `fourplex_prospects.xlsx` — formatted review workbook (generated by the included workbook builder when the Codex artifact runtime is available).

Raw exports contain owner names and mailing addresses. Keep them private and use them only for lawful real-estate research and outreach. The `outputs/` directory is ignored by Git.

## Quick start

Python 3.11+ is sufficient; the extractor uses only the standard library.

```powershell
python -m anchorage_fourplex --output-dir outputs/latest
```

From a source checkout without installing:

```powershell
$env:PYTHONPATH = "src"
python -m anchorage_fourplex --output-dir outputs/latest
```

Useful options:

```text
--minimum-years-owned 20   Minimum apparent ownership duration (default 20)
--as-of YYYY-MM-DD         Scoring date (default: today)
--include-geometry         Include parcel centroid coordinates
--timeout 60               HTTP timeout in seconds
```

## Method

The downloader first requests all matching ArcGIS object IDs, then retrieves records in bounded chunks. The base query is:

```sql
Total_Living_Units = 4 AND GIS_Category = 'Parcel'
```

`Deed_Date` is used as the apparent acquisition date. A deed date is a screening indicator—not a complete ownership history. Trust, estate, entity, or intra-family transfers can reset it. Recorder research is required before treating ownership duration as confirmed.

The score is deliberately explainable:

| Signal | Points |
|---|---:|
| Owned 20–24 years | 20 |
| Owned 25–34 years | 30 |
| Owned 35+ years | 40 |
| Mailing address differs from property | 15 |
| Mailing state is outside Alaska | 20 |
| Owner appears to be an individual/estate/trust | 10 |
| Building built 1979 or earlier | 15 |
| Building built 1980–1989 | 10 |
| Building built 1990–1999 | 5 |
| Same normalized owner has 2 fourplex parcels | 5 |
| Same normalized owner has 3–4 fourplex parcels | 10 |
| Same normalized owner has 5+ fourplex parcels | 15 |

Version 2 retains the original `Opportunity_Score` and adds `Enhanced_Opportunity_Score`, which includes the visible portfolio bonus and is capped at 100. Owner matching is deliberately conservative: names are normalized for punctuation, spacing, common legal suffixes, and trustee roles, but matches still require human verification. Portfolio counts cover fourplex parcels in this dataset—not every property an owner may control.

The output calls this an opportunity score, never a factual “tired owner” designation. Missing data earns no points and is exposed through quality flags.

## Data source

- [Municipality of Anchorage Property Information map](https://experience.arcgis.com/experience/3fab5d36349c451aa40402838530d1d4)
- [Public Property Information feature layer](https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services/PropertyInformation_Hosted/FeatureServer/0)

## Testing

```powershell
$env:PYTHONPATH = "src"
python -m unittest discover -s tests -v
```

## Limitations

- The service covers the Municipality of Anchorage, not only the Anchorage Bowl.
- Unit count and deed date are assessor fields and may be incomplete or lag real-world changes.
- Absentee status is inferred by comparing normalized property and mailing addresses.
- Tax delinquency, code violations, probate, permits, refinancing, rents, and full deed-chain verification require additional authorized sources and are not guessed.
- Scores rank public-record signals; they are not claims about an owner's motivation, condition, finances, or willingness to sell.
- Normalized names can still create false matches or miss related entities; beneficial ownership requires corporate or recorder enrichment.

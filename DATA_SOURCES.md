# Data sources

## Main data: Data Dubai (Dubai Land Department)
- Transactions: https://data.dubai/en/l/470061 (2 CSV files, about 1.13 GB, dated 2026-12-28)
- Rent contracts: https://data.dubai/en/l/468586 (11 CSV files, about 5.2 GB, dated 2026-12-28)
- Downloaded: all 13 files on 2026-12-29, sizes match the site.
- Clean-up: Nasser asked for the 13 raw files to be deleted once Project 1 no longer needs them.
- Licence: Data Dubai open data licence, shown on each dataset page. Read 2026-12-29.
- Allowed: copying, publishing, adapting and derived work, commercial or not.
- We must:
  - name the Dubai Land Department and link to the dataset
  - not use government names or logos in a way that suggests they back this project
  - not publish personal data, or present the data misleadingly
  - offer any cleaned or changed copy of the data that we publish under the same licence (charts and the site itself are exempt)
  - not sell the original data

## Map: OpenStreetMap and Wikidata
- Coastline (Overpass API) and 32 area centres (Nominatim), fetched 2026-12-29. Licence: ODbL, credit "© OpenStreetMap contributors".
- Two centres (Dubai Sports City, International City Phase 1) from Wikidata, CC0.
- Centres are approximate. No open file of area boundaries was found, so the map uses bubbles.

## Legal check, 2026-12-29
Not legal advice. Read in full: the Data Dubai licence PDF and site terms. Read: GSAP licence, D3 and font licences, OpenStreetMap's Nominatim policy.
- Dubai and OpenStreetMap data are kept in separate files, because each licence has its own sharing rule. See `LICENSES.md`.
- Clause 2.3.1 bans misleading use, so figures from few sales are shown with their likely range.
- Never publish the raw files, use government logos, or suggest an official link.
- UAE advertiser permit: news and guides report an exemption for promoting your own work on a personal account. Not confirmed on an official page.
- UAE financial influencer licence: covers recommendations on financial products and services. Keep posts factual and never tell people where to buy.
- Dubai property ads need a permit. Never add listings, agent links, sponsors or paid promotion without checking first.

## Checking only: Dubai Land Department website export
- https://dubailand.gov.ae/en/open-data/real-estate-data
- `data/raw/transactions-2026-11.csv`, downloaded 2026-12-29, 16,349 rows, 1 to 30 November 2026
- That website's terms cover personal, non-commercial use, so don't publish this file or build on it. Use it only to check our numbers.

## Found in the November file
- A deal can cover several properties, with the same number on each row and sometimes the same total value. Mostly mortgages: one portfolio repeats its value on 255 rows. Never sum or average value by row without handling this.
- 155 fully identical rows. They may be separate units in one deal, so check before removing.
- Area names mix upper and lower case; six names differ only by case or spaces.
- Usage is blank on every row. Sales, mortgages and gifts are mixed together.
- 118 areas had a single-flat sale in November, but only 59 had 30 or more.

## Known limits of the full data
- Rents: about 7% of contracts are removed because the size is missing, a placeholder (often 1 sqm) or belongs to the whole building. Older districts such as Al Muteena, Naif and Al Mararr lose the most (36-60%), so don't draw per-sqm conclusions there.
- Yields use new contracts only, because renewals lag behind the market. They are before service charges, fees, empty months and mortgage costs.
- Official areas can cover several communities. Common names in `sql/area_names.csv` come from the community names inside the data.
- The latest months can still grow as late registrations arrive.

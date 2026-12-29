# Dubai: Rent or Buy?

A data analysis project with SQL, Python, Power BI, machine learning and D3.

**Where in Dubai are flat prices rising fastest, and where does renting beat buying?**

1. **The fastest rises are inland.** Ready flats in Dubai Silicon Oasis rose 21.5% in a year, but on only 177 sales, so the likely range is 14% to 26%. Jumeirah Village Triangle (+17.4%) and Liwan & Falcon City (+16.0%) follow.
2. **Cheaper areas earn more rent for the price.** A year's rent is 9.3% of the price in International City Phase 1 and 4.7% on Palm Jumeirah, before costs.
3. **Buying needs time.** For a typical one-bed in Jumeirah Village Circle, buying becomes cheaper after about 3 years. On Palm Jumeirah it takes about 5. This depends on the assumptions, which you can change on the site.

**[Open the live site](https://nasrawi04.github.io/dubai-rent-or-buy-data-analysis/)**

![3D-style map of Dubai where taller columns mean higher prices](docs/map.jpg)
![Rent or buy calculator](docs/calculator.jpg)

## Power BI dashboard
![Overview page: sales, prices and rents](docs/dashboard-overview.jpg)

Four pages: Overview, Areas, Rent, and a detail page for any one area. [Watch the 45-second tour](https://nasrawi04.github.io/dubai-rent-or-buy-data-analysis/#dashboard), or see [every page and formula](dashboard/README.md).

This is an independent student project, not financial or investment advice.

## The data
745,526 home sales and 4,225,871 home rental contracts since January 2018, from the Dubai Land Department's open data. "Last 12 months" means December 2025 to November 2026. Sources, licence and known problems: [DATA_SOURCES.md](DATA_SOURCES.md).

## Run it
Put the CSV files from the two pages in `DATA_SOURCES.md` into `data/raw/`, then:

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
```
```bash
.venv/bin/python src/build.py
```
```bash
node serve.mjs
```

`build.py` cleans the data, runs 9 checks and stops if one fails, then writes the dashboard tables and the website file. It takes about 8 seconds on an M4 Mac. Run `.venv/bin/python ml/price_model.py` first if you want to retrain the price model.

| Folder | What is in it |
|---|---|
| `sql/` | Cleaning and analysis in DuckDB |
| `src/` | The one-command pipeline |
| `ml/` | Price model |
| `site/` | The scroll story and calculator (D3, GSAP) |
| `dashboard/` | Power BI dashboard: model, formulas and checks |

## How the numbers work
- **Medians, not averages,** so a few huge deals don't distort an area.
- **Growth** compares flats with the same number of bedrooms, year on year, then combines them. Areas need 100 matching sales in both years, which leaves 34.
- **Likely range** redraws each area's sales at random 400 times (a bootstrap) and keeps the middle 95% of results. Six areas fell, but only two by a clear margin.
- **Rent as % of price** uses new contracts only, matched by area and bedrooms.
- **New against renewing tenants:** the simple median gap is about 30%, but that is mostly because new contracts are in pricier areas. Comparing the same area and bedrooms, it peaked at 17% in early 2025 and was 6% in the third quarter of 2026.

## Price model
Trained on 428,806 sales from 2023 to 2025 and tested on 128,366 from 2026.

| Model | Typical error | Within 10% of the real price |
|---|---|---|
| Random forest | 10.1% | 49.8% |
| Simple rule: size × the area's usual price | 12.9% | 40.0% |
| Linear regression | 14.8% | 36.6% |

Linear regression lost to the simple rule, so I kept it in the table as a reminder that a model has to earn its place.

## Limits
- About 7% of rental contracts were removed because the size was missing or belonged to a whole building. Older districts such as Naif lose the most.
- Contracts covering several homes are left out, because each line repeats the full amount.
- Rent figures are before service charges, fees and empty months.
- The calculator's assumptions (mortgage rate, fees, growth) are my starting points, not forecasts.
- Some official districts cover several communities, and map bubbles sit at approximate centres.
- The newest months can still rise a little as late registrations arrive.

## Credits
Contains data from the Dubai Land Department, adapted from [Real Estate Transactions](https://data.dubai/en/l/470061) and [Rent Contracts](https://data.dubai/en/l/468586) on Data Dubai. Independent, and not endorsed by any government body. Licences for each file: [LICENSES.md](LICENSES.md).

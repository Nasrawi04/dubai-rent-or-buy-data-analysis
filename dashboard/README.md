# Power BI dashboard

Built in Power BI Desktop on 3 million rows, with 37 measures in DAX. [Watch the 45-second tour](https://nasrawi04.github.io/dubai-rent-or-buy-data-analysis/#dashboard).

## Pages
**Overview:** sales, prices and rents, with filters for home type, bedrooms and area.
![Overview page](../docs/dashboard-overview.jpg)

**Areas:** one-year price growth for 34 areas, with the likely range for each.
![Areas page](../docs/dashboard-areas.jpg)

**Rent:** a year of rent as a share of the price, and what new tenants pay compared with renewing ones.
![Rent page](../docs/dashboard-rent.jpg)

**Area detail:** right-click any area and choose Drill through.
![Area detail page](../docs/dashboard-area-detail.jpg)

## How it is built
- **Star schema:** sales and rents are fact tables, joined to shared tables for area, date, bedrooms and home type. Every filter works on both.
- **Speed:** the rolling 12-month price is worked out in advance for the whole city, and live for single areas.
- **Checks:** 30 numbers were worked out separately in SQL, and all 30 match ([checks.csv](checks.csv)).
- **Too little data:** prices need at least 30 sales, and growth needs 100 matching sales in each year. Otherwise the dashboard shows a blank.

## Files
| File | What is in it |
|---|---|
| [measures.md](measures.md) | Every formula, with a plain explanation |
| `project/` | The report and data model as text files |
| `checks.csv` | The 30 checks |

To open `project/dubai.pbip`, run `python src/build.py` first, then set the `DataFolder` parameter to your `data/processed` folder. The finished `.pbix` is not here because it holds all the rows.

**Known limits:** about 4% of sales rows and 6% of rent rows are exact repeats. They may be identical homes in the same building, so they were kept.

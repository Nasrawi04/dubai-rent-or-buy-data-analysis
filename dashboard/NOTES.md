# Power BI dashboard notes

For the Windows build. Copy the whole `data/processed/` folder (about 160 MB) to the laptop: the two `fact_` files are too big for GitHub.

## Model (star schema, import mode)
| From | To | Relationship |
|---|---|---|
| `fact_sales[area_id]`, `fact_rents[area_id]` | `dim_area[area_id]` | many to one |
| `fact_sales[sale_date]`, `fact_rents[start_date]` | `dim_date[date]` | many to one |
| `yield_by_bedrooms[area_id]` | `dim_area[area_id]` | many to one |
| `area_summary[area_id]` | `dim_area[area_id]` | one to one, single direction from dim_area |

Single-direction filters. Mark `dim_date` as the date table. Sort `month` by `month_no`. Hide ID columns and turn off auto date/time. Leave `market_monthly` and `rent_monthly` out: the fact tables cover them. `rent_gap` stands alone.
`fact_sales` starts in 2018, `fact_rents` in 2023.

## Measures
```DAX
Sales = COUNTROWS ( fact_sales )
Median price per sqm = MEDIAN ( fact_sales[price_per_sqm] )
Median price = MEDIAN ( fact_sales[price_aed] )
Sales last year = CALCULATE ( [Sales], SAMEPERIODLASTYEAR ( dim_date[date] ) )
Sales change = DIVIDE ( [Sales] - [Sales last year], [Sales last year] )
New rent per sqm = CALCULATE ( MEDIAN ( fact_rents[rent_per_sqm] ), fact_rents[contract_type] = "New" )
Price per sqm if enough sales = IF ( [Sales] >= 30, [Median price per sqm] )
Same-mix growth = SELECTEDVALUE ( area_summary[price_growth] )
Rent % of price = SELECTEDVALUE ( area_summary[gross_yield] )
```
Growth and rent % come from `area_summary` because they match bedrooms like for like. Don't rebuild them from plain medians: the answers will differ.

## Pages
1. **Overview:** sales, median price per sqm and sales change cards; price trend by stage; sales by month.
2. **Areas:** ranked growth with the likely range (`growth_low`, `growth_high`), growth against rent %, table.
3. **Rent:** rent % by bedrooms, new against renewing gap (`rent_gap`).

Slicers: year, home type, stage, bedrooms. Add a "How to read this" note: medians, 30-sale minimum, not investment advice, source line from the README.

## Check these numbers after the refresh
| Filter | Expected |
|---|---|
| All `fact_sales` rows | 745,526 |
| All `fact_rents` rows | 2,272,699 |
| Flats, November 2026, sales | 7,838 |
| Flats, Ready, November 2026, median price per sqm | 16,027 |
| Dubai Silicon Oasis, same-mix growth | 21.5% |
| International City Phase 1, rent % of price | 9.3% |

Colours are in `theme.json` and match the website.

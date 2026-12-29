# Measures

Each number in the dashboard comes from one of these. The formula (DAX) is under each one.

## Sales

**Sales**: Number of homes sold.

```dax
COUNTROWS ( fact_sales )
```

**Sales value**: Total price of all homes sold, in AED.

```dax
SUM ( fact_sales[price_aed] )
```

## Prices

**Median price per sqm**: The middle price per square metre, in AED: half of the sales cost more and half cost less.

```dax
MEDIAN ( fact_sales[price_per_sqm] )
```

**Median price**: The middle sale price, in AED.

```dax
MEDIAN ( fact_sales[price_aed] )
```

## Dates

**Data end**: Last day of the last complete month in the sales data.

```dax
EOMONTH ( CALCULATE ( MAX ( fact_sales[sale_date] ), ALL ( fact_sales ) ), -1 )
```

## Sales

**Sales L12M**: Homes sold in the last 12 complete months.

```dax
VAR e = [Data end]
RETURN CALCULATE ( [Sales], DATESINPERIOD ( dim_date[date], e, -12, MONTH ) )
```

**Sales previous 12M**: Homes sold in the 12 months before that.

```dax
VAR e = EOMONTH ( [Data end], -12 )
RETURN CALCULATE ( [Sales], DATESINPERIOD ( dim_date[date], e, -12, MONTH ) )
```

**Sales change**: How much the last 12 months of sales changed from the 12 months before.

```dax
DIVIDE ( [Sales L12M] - [Sales previous 12M], [Sales previous 12M] )
```

## Prices

**Price per sqm L12M**: Middle price per square metre over the last 12 months, in AED. Blank when there are fewer than 30 sales.

```dax
VAR e = [Data end]
RETURN IF ( [Sales L12M] >= 30,
    CALCULATE ( [Median price per sqm], DATESINPERIOD ( dim_date[date], e, -12, MONTH ) ) )
```

**Price per sqm rolling 12M**: Middle price per square metre over the 12 months ending in each month, in AED. Blank when there are fewer than 30 sales.

```dax
VAR h = IF ( ISFILTERED ( dim_home_type ), SELECTEDVALUE ( dim_home_type[home_type] ), "All" )
VAR b = IF ( ISFILTERED ( dim_bedrooms ), SELECTEDVALUE ( dim_bedrooms[bedrooms] ), "All" )
VAR s = IF ( ISFILTERED ( fact_sales[stage] ), SELECTEDVALUE ( fact_sales[stage] ) )
VAR d = MAX ( dim_date[date] )
VAR ready = NOT ISFILTERED ( dim_area ) && NOT ISBLANK ( h ) && NOT ISBLANK ( b ) && NOT ISBLANK ( s ) && d = EOMONTH ( d, 0 )
RETURN IF ( ready,
    LOOKUPVALUE ( rolling_citywide[price], rolling_citywide[month_start], EOMONTH ( d, -1 ) + 1,
        rolling_citywide[stage], s, rolling_citywide[home], h, rolling_citywide[beds], b ),
    [Rolling price live] )
```

**Rolling price live**: Works out the rolling price from the sales rows. Used for one area at a time, and to fill the rolling_citywide table. Blank when there are fewer than 30 sales.

```dax
VAR d = MAX ( dim_date[date] )
VAR startDate = CALCULATE ( MIN ( dim_date[date] ), ALL ( dim_date ) )
VAR w = DATESINPERIOD ( dim_date[date], d, -12, MONTH )
RETURN IF ( d <= [Data end] && d >= EOMONTH ( startDate, 11 ) && CALCULATE ( [Sales], w ) >= 30,
    CALCULATE ( [Median price per sqm], w ) )
```

## Rents

**New contracts L12M**: New rental contracts that started in the last 12 months. Renewals are left out.

```dax
VAR e = [Data end]
RETURN CALCULATE ( COUNTROWS ( fact_rents ), fact_rents[contract_type] = "New",
    DATESINPERIOD ( dim_date[date], e, -12, MONTH ) )
```

**New rent per sqm L12M**: Middle yearly rent per square metre on new contracts in the last 12 months, in AED. Blank when there are fewer than 30 contracts.

```dax
VAR e = [Data end]
RETURN IF ( [New contracts L12M] >= 30,
    CALCULATE ( MEDIAN ( fact_rents[rent_per_sqm] ), fact_rents[contract_type] = "New",
        DATESINPERIOD ( dim_date[date], e, -12, MONTH ) ) )
```

## Areas

**Price growth**: One-year price change for ready flats in one area, comparing the same bedrooms. Blank in totals.

```dax
SELECTEDVALUE ( area_summary[price_growth] )
```

**Growth low**: Lower end of the likely range for price growth.

```dax
SELECTEDVALUE ( area_summary[growth_low] )
```

**Growth high**: Upper end of the likely range for price growth.

```dax
SELECTEDVALUE ( area_summary[growth_high] )
```

## Rents

**Rent % of price**: A year of rent as a share of the price, for ready flats with the same bedrooms, before costs. Blank in totals.

```dax
SELECTEDVALUE ( area_summary[gross_yield] )
```

**Rent % by bedrooms**: A year of rent as a share of the price, for one area and one bedroom count.

```dax
SELECTEDVALUE ( yield_by_bedrooms[gross_yield] )
```

**New tenant gap**: How much more new tenants pay than tenants who renew, in one quarter.

```dax
SELECTEDVALUE ( rent_gap[gap] )
```

## Areas

**Area price per sqm**: Middle price per square metre of the ready flats behind the growth figure, in AED.

```dax
SELECTEDVALUE ( area_summary[median_price_per_sqm] )
```

**Matching sales**: Ready-flat sales in the last 12 months that the growth figure is based on.

```dax
SELECTEDVALUE ( area_summary[sales_12m] )
```

## Rents

**Typical price**: Middle price of a ready flat for one area and one bedroom count, in AED.

```dax
SELECTEDVALUE ( yield_by_bedrooms[price_aed] )
```

**Typical yearly rent**: Middle yearly rent on new contracts for one area and one bedroom count, in AED.

```dax
SELECTEDVALUE ( yield_by_bedrooms[annual_rent_aed] )
```

## Titles

**Overview title**: Page title that turns neutral when a filter changes what the page shows.

```dax
VAR isDefault = SELECTEDVALUE ( dim_home_type[home_type] ) = "Flat" && NOT ISFILTERED ( dim_bedrooms ) && NOT ISFILTERED ( dim_area )
VAR home = SWITCH ( SELECTEDVALUE ( dim_home_type[home_type] ), "Flat", "flats", "Villa", "villas", "all homes" )
VAR beds = IF ( ISFILTERED ( dim_bedrooms ), SELECTEDVALUE ( dim_bedrooms[bedrooms], "several sizes" ) & " " )
VAR place = IF ( ISFILTERED ( dim_area ), SELECTEDVALUE ( dim_area[area], COUNTROWS ( VALUES ( dim_area[area] ) ) & " areas" ) & ": ", "Sales and prices: " )
RETURN IF ( isDefault, "Fewer flats are selling, but ready prices are holding", place & beds & home )
```

## Rents

**New rent per sqm by month**: Middle yearly rent per square metre on new contracts that started in each month, in AED. Blank when there are fewer than 30.

```dax
IF ( MAX ( dim_date[date] ) <= [Data end] && CALCULATE ( COUNTROWS ( fact_rents ), fact_rents[contract_type] = "New" ) >= 30,
    CALCULATE ( MEDIAN ( fact_rents[rent_per_sqm] ), fact_rents[contract_type] = "New" ) )
```

## Titles

**Overview story**: One-sentence summary under the Overview title.

```dax
VAR home = SWITCH ( SELECTEDVALUE ( dim_home_type[home_type] ), "Flat", "flats", "Villa", "villas", "homes" )
VAR c = [Sales change]
RETURN IF ( ISBLANK ( [Sales L12M] ), "No sales in the last 12 months for this choice.", FORMAT ( [Sales L12M], "#,0" ) & " " & home & " sold in the last 12 months" & IF ( NOT ISBLANK ( c ), ", " & IF ( c < 0, "down ", "up " ) & FORMAT ( ABS ( c ), "0.0%" ) & " on the year before" ) & "." )
```

**Areas story**: One-sentence summary under the Areas title.

```dax
VAR t = TOPN ( 1, ALL ( area_summary ), area_summary[price_growth], DESC )
RETURN "Ready flats in " & MAXX ( t, area_summary[area] ) & " rose about " & FORMAT ( MAXX ( t, area_summary[price_growth] ), "0%" ) & " in a year, the most of " & COUNTROWS ( ALL ( area_summary ) ) & " areas."
```

**Rent story**: One-sentence summary under the Rent title.

```dax
VAR t = TOPN ( 1, ALL ( area_summary ), area_summary[gross_yield], DESC )
RETURN "In " & MAXX ( t, area_summary[area] ) & ", a year of rent is worth " & FORMAT ( MAXX ( t, area_summary[gross_yield] ), "0.0%" ) & " of the price, before costs."
```

**Sales change text**: Sales change written out for the card.

```dax
IF ( NOT ISBLANK ( [Sales change] ), IF ( [Sales change] < 0, UNICHAR ( 9660 ), UNICHAR ( 9650 ) ) & " " & FORMAT ( ABS ( [Sales change] ), "0.0%" ) & " on the year before" )
```

**Area title**: Name of the area that was chosen.

```dax
SELECTEDVALUE ( dim_area[area], "Right-click an area and choose Drill through" )
```

**Growth range text**: The likely range for price growth, written out.

```dax
IF ( NOT ISBLANK ( [Growth low] ), FORMAT ( [Growth low], "+0.0%;-0.0%;0.0%" ) & " to " & FORMAT ( [Growth high], "+0.0%;-0.0%;0.0%" ), IF ( HASONEVALUE ( dim_area[area] ), "Too few matching sales" ) )
```

**Tip Area price per sqm**: Price per square metre as text for the tooltip.

```dax
IF ( ISBLANK ( [Area price per sqm] ), "Too few sales", FORMAT ( [Area price per sqm], "#,0" ) )
```

**Tip Price growth**: Growth as text for the tooltip.

```dax
IF ( ISBLANK ( [Price growth] ), "Too few sales", FORMAT ( [Price growth], "+0.0%;-0.0%;0.0%" ) )
```

**Tip Rent % of price**: Rent share as text for the tooltip.

```dax
IF ( ISBLANK ( [Rent % of price] ), "Too few contracts", FORMAT ( [Rent % of price], "0.0%" ) )
```

**Tip Matching sales**: Matching sales as text for the tooltip.

```dax
IF ( ISBLANK ( [Matching sales] ), "Too few sales", FORMAT ( [Matching sales], "#,0" ) )
```

**Growth bar colour**: Orange for the three fastest-rising areas, grey-blue for the rest.

```dax
VAR g = [Price growth]
RETURN IF ( NOT ISBLANK ( g ), IF ( COUNTROWS ( FILTER ( ALL ( area_summary ), area_summary[price_growth] > g ) ) < 3, "#E8794F", "#5D858F" ) )
```

**Rent bar colour**: Orange for the three cheapest areas per square metre, grey-blue for the rest.

```dax
VAR p = [Area price per sqm]
RETURN IF ( NOT ISBLANK ( p ), IF ( COUNTROWS ( FILTER ( ALL ( area_summary ), area_summary[median_price_per_sqm] < p ) ) < 3, "#E8794F", "#5D858F" ) )
```

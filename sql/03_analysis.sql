-- Compares the last 12 full months with the 12 months before.
-- "Same mix" growth: work out growth for each bedroom count, then average them,
-- so a year with more small flats does not look like a price change.
SET VARIABLE now_start  = date_trunc('month', getvariable('data_date')::DATE) - INTERVAL 12 MONTH;
SET VARIABLE now_end    = date_trunc('month', getvariable('data_date')::DATE);
SET VARIABLE prev_start = date_trunc('month', getvariable('data_date')::DATE) - INTERVAL 24 MONTH;

CREATE OR REPLACE TABLE dim_area AS
SELECT area_id, any_value(o.area_name) AS official_name,
       coalesce(any_value(n.common_name), any_value(o.area_name)) AS area
FROM (SELECT area_id, area_name FROM sales UNION SELECT area_id, area_name FROM rents) o
LEFT JOIN read_csv('sql/area_names.csv') n USING (area_id)
GROUP BY area_id;

CREATE OR REPLACE TABLE sales_growth AS
WITH cells AS (
  SELECT area_id, bedrooms,
         count(*) FILTER (WHERE sale_date >= getvariable('now_start'))              AS n_now,
         count(*) FILTER (WHERE sale_date <  getvariable('now_start'))              AS n_prev,
         median(price_per_sqm) FILTER (WHERE sale_date >= getvariable('now_start')) AS p_now,
         median(price_per_sqm) FILTER (WHERE sale_date <  getvariable('now_start')) AS p_prev
  FROM sales
  WHERE home_type = 'Flat' AND stage = 'Ready' AND bedrooms <> 'Unknown'
    AND sale_date >= getvariable('prev_start') AND sale_date < getvariable('now_end')
  GROUP BY ALL
)
SELECT area_id, sum(n_now) AS sales_12m, sum(n_prev) AS sales_prev_12m,
       sum((p_now / p_prev - 1) * n_now) / sum(n_now) AS price_growth
FROM cells WHERE n_now >= 30 AND n_prev >= 30
GROUP BY area_id HAVING sum(n_now) >= 100 AND sum(n_prev) >= 100;

-- Gross yield = yearly rent / price, both per sqm, same area and bedrooms.
-- New contracts only: renewals lag behind the market.
CREATE OR REPLACE TABLE yield_cells AS
WITH s AS (
  SELECT area_id, bedrooms, count(*) AS n_sales, median(price_aed) AS price_aed, median(price_per_sqm) AS price_per_sqm
  FROM sales WHERE home_type = 'Flat' AND stage = 'Ready' AND bedrooms <> 'Unknown'
    AND sale_date >= getvariable('now_start') AND sale_date < getvariable('now_end')
  GROUP BY ALL HAVING count(*) >= 30
), r AS (
  SELECT area_id, bedrooms, count(*) AS n_rents, median(annual_rent_aed) AS annual_rent_aed, median(rent_per_sqm) AS rent_per_sqm
  FROM rents WHERE home_type = 'Flat' AND contract_type = 'New' AND bedrooms <> 'Unknown'
    AND start_date >= getvariable('now_start') AND start_date < getvariable('now_end')
  GROUP BY ALL HAVING count(*) >= 30
)
SELECT *, rent_per_sqm / price_per_sqm AS gross_yield FROM s JOIN r USING (area_id, bedrooms);

CREATE OR REPLACE TABLE area_summary AS
SELECT a.area_id, a.area, a.official_name, g.sales_12m, g.sales_prev_12m,
       p.median_price_per_sqm, g.price_growth, y.gross_yield, y.new_rents_12m
FROM dim_area a
JOIN sales_growth g USING (area_id)
JOIN (SELECT area_id, median(price_per_sqm) AS median_price_per_sqm FROM sales
      WHERE home_type = 'Flat' AND stage = 'Ready'
        AND sale_date >= getvariable('now_start') AND sale_date < getvariable('now_end') GROUP BY 1) p USING (area_id)
LEFT JOIN (SELECT area_id, sum(gross_yield * n_rents) / sum(n_rents) AS gross_yield, sum(n_rents) AS new_rents_12m
           FROM yield_cells GROUP BY 1) y USING (area_id);

CREATE OR REPLACE TABLE market_monthly AS
SELECT date_trunc('month', sale_date)::DATE AS month, home_type, stage, count(*) AS sales,
       median(price_per_sqm) AS median_price_per_sqm, sum(price_aed) AS total_value_aed
FROM sales WHERE sale_date < getvariable('now_end') GROUP BY ALL;

CREATE OR REPLACE TABLE rent_monthly AS
SELECT date_trunc('month', start_date)::DATE AS month, home_type, contract_type, count(*) AS contracts,
       median(rent_per_sqm) AS median_rent_per_sqm
FROM rents WHERE start_date < getvariable('now_end') GROUP BY ALL;

-- How much more new tenants pay than people renewing, for the same area and bedrooms.
-- The raw medians mislead: new contracts are more common in pricier areas.
CREATE OR REPLACE TABLE rent_gap AS
WITH cells AS (
  SELECT date_trunc('quarter', start_date)::DATE AS quarter, area_id, bedrooms,
         count(*) AS n,
         count(*) FILTER (WHERE contract_type = 'New') AS n_new,
         median(annual_rent_aed) FILTER (WHERE contract_type = 'New') AS new_rent,
         median(annual_rent_aed) FILTER (WHERE contract_type = 'Renew') AS renewal_rent
  FROM rents WHERE home_type = 'Flat' AND bedrooms <> 'Unknown'
    AND start_date < date_trunc('quarter', getvariable('data_date')::DATE)
  GROUP BY ALL
)
SELECT quarter, count(*) AS area_bedroom_pairs, sum((new_rent / renewal_rent - 1) * n) / sum(n) AS gap
FROM cells WHERE n_new >= 20 AND n - n_new >= 20 GROUP BY quarter;

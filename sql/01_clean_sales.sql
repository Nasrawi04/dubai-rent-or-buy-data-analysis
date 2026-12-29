-- One row per normal home sale (flat or villa) since 2018.
-- Left out: mortgages, gifts, land, whole-development deals and lease-to-own.
CREATE OR REPLACE TABLE sales_all AS
SELECT
  transaction_id,
  TRY_CAST(instance_date AS DATE)                       AS sale_date,
  CAST(area_id AS INTEGER)                              AS area_id,
  trim(area_name_en)                                    AS area_name,
  CASE WHEN property_sub_type_en = 'Flat' THEN 'Flat' ELSE 'Villa' END AS home_type,
  CASE WHEN reg_type_en LIKE 'Off-Plan%' THEN 'Off-plan' ELSE 'Ready' END AS stage,
  CASE WHEN rooms_en = 'Studio' THEN 'Studio'
       WHEN regexp_matches(rooms_en, '^[1-3] B/R$') THEN left(rooms_en, 1) || ' bed'
       WHEN regexp_matches(rooms_en, '^[4-9] B/R$') THEN '4+ bed'
       ELSE 'Unknown' END                               AS bedrooms,
  TRY_CAST(procedure_area AS DOUBLE)                    AS size_sqm,
  TRY_CAST(actual_worth AS DOUBLE)                      AS price_aed,
  TRY_CAST(actual_worth AS DOUBLE) / nullif(TRY_CAST(procedure_area AS DOUBLE), 0) AS price_per_sqm
FROM read_csv(getvariable('sales_files'), all_varchar = true)
WHERE trans_group_en = 'Sales'
  AND property_usage_en = 'Residential'
  AND property_sub_type_en IN ('Flat', 'Villa')
  AND procedure_name_en IN ('Sell', 'Sell - Pre registration', 'Delayed Sell', 'Sale On Payment Plan')
  AND instance_date >= '2018-01-01';

-- Remove obvious errors: impossible sizes, or a price per sqm more than 4 times
-- above or below the normal price for the same area, home type, stage and year.
CREATE OR REPLACE TABLE sales AS
WITH typical AS (
  SELECT *, median(price_per_sqm) OVER (PARTITION BY area_id, home_type, stage, year(sale_date)) AS mid
  FROM sales_all
  WHERE sale_date IS NOT NULL AND price_aed > 0
    AND size_sqm BETWEEN 15 AND 5000
)
SELECT * EXCLUDE (mid) FROM typical WHERE price_per_sqm BETWEEN mid / 4 AND mid * 4;

-- One row per single-home rent contract since 2018.
-- A contract covering several properties repeats its full amount on every line, so those are left out.
CREATE OR REPLACE TABLE rents_all AS
SELECT
  contract_id,
  TRY_CAST(contract_start_date AS DATE)                 AS start_date,
  CAST(area_id AS INTEGER)                              AS area_id,
  trim(area_name_en)                                    AS area_name,
  CASE WHEN ejari_property_type_en IN ('Flat', 'Studio') THEN 'Flat' ELSE 'Villa' END AS home_type,
  contract_reg_type_en                                  AS contract_type,
  CASE WHEN ejari_property_sub_type_en = 'Studio' THEN 'Studio'
       WHEN regexp_matches(ejari_property_sub_type_en, '^[1-3] ?bed') THEN left(ejari_property_sub_type_en, 1) || ' bed'
       WHEN regexp_matches(ejari_property_sub_type_en, '^[4-9] ?bed') THEN '4+ bed'
       ELSE 'Unknown' END                               AS bedrooms,
  TRY_CAST(actual_area AS DOUBLE)                       AS size_sqm,
  TRY_CAST(annual_amount AS DOUBLE)                     AS annual_rent_aed,
  TRY_CAST(annual_amount AS DOUBLE) / nullif(TRY_CAST(actual_area AS DOUBLE), 0) AS rent_per_sqm
FROM read_csv(getvariable('rent_files'), all_varchar = true, strict_mode = false)
WHERE property_usage_en = 'Residential'
  AND ejari_property_type_en IN ('Flat', 'Studio', 'Villa', 'Complex Villas')
  AND no_of_prop = '1'
  AND contract_start_date >= '2018-01-01'
  AND contract_start_date <= getvariable('data_date')
QUALIFY count(*) OVER (PARTITION BY contract_id) = 1;

CREATE OR REPLACE TABLE rents AS
WITH typical AS (
  SELECT *, median(rent_per_sqm) OVER (PARTITION BY area_id, home_type, year(start_date)) AS mid
  FROM rents_all
  WHERE start_date IS NOT NULL AND annual_rent_aed > 0
    AND size_sqm BETWEEN 15 AND 5000
)
SELECT * EXCLUDE (mid) FROM typical WHERE rent_per_sqm BETWEEN mid / 4 AND mid * 4;

"""Raw files to clean tables, checks and dashboard files. Run from the project folder:
.venv/bin/python src/build.py
"""
from pathlib import Path
import json
import duckdb
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/processed"
SALES = "data/raw/transactions_2026-12-28*.csv"
RENTS = "data/raw/rent_contracts_2026-12-28*.csv"

EXPORTS = {
    "dim_area": "SELECT * FROM dim_area ORDER BY area_id",
    "dim_date": """SELECT d::DATE AS date, year(d) AS year, month(d) AS month_no, strftime(d, '%b') AS month,
                   quarter(d) AS quarter, date_trunc('month', d)::DATE AS month_start
                   FROM range(DATE '2018-01-01', DATE '2027-01-01', INTERVAL 1 DAY) t(d)""",
    "fact_sales": """SELECT sale_date, area_id, home_type, stage, bedrooms, round(size_sqm, 1) AS size_sqm,
                     round(price_aed) AS price_aed, round(price_per_sqm) AS price_per_sqm FROM sales ORDER BY ALL""",
    "fact_rents": """SELECT start_date, area_id, home_type, contract_type, bedrooms, round(size_sqm, 1) AS size_sqm,
                     round(annual_rent_aed) AS annual_rent_aed, round(rent_per_sqm) AS rent_per_sqm
                     FROM rents WHERE start_date >= '2023-01-01' ORDER BY ALL""",
    "area_summary": "SELECT * FROM area_summary ORDER BY price_growth DESC",
    "yield_by_bedrooms": "SELECT a.area, y.* FROM yield_cells y JOIN dim_area a USING (area_id) ORDER BY area, bedrooms",
    "market_monthly": "SELECT * FROM market_monthly ORDER BY ALL",
    "rent_gap": "SELECT * FROM rent_gap ORDER BY quarter",
    "rent_monthly": "SELECT * FROM rent_monthly ORDER BY ALL",
}

CHECKS = {
    "sales have no repeated IDs": "SELECT count(*) - count(DISTINCT transaction_id) FROM sales",
    "rents have no repeated IDs": "SELECT count(*) - count(DISTINCT contract_id) FROM rents",
    "no missing sale values": "SELECT count(*) FROM sales WHERE sale_date IS NULL OR area_id IS NULL OR price_per_sqm IS NULL",
    "no missing rent values": "SELECT count(*) FROM rents WHERE start_date IS NULL OR area_id IS NULL OR rent_per_sqm IS NULL",
    "every sale has an area": "SELECT count(*) FROM sales ANTI JOIN dim_area USING (area_id)",
    "every rent has an area": "SELECT count(*) FROM rents ANTI JOIN dim_area USING (area_id)",
    "area names are unique": "SELECT count(*) - count(DISTINCT area) FROM dim_area",
    "growth sits inside its likely range": "SELECT count(*) FROM area_summary WHERE price_growth NOT BETWEEN growth_low AND growth_high",
    "yields are between 1% and 20%": "SELECT count(*) FROM yield_cells WHERE gross_yield NOT BETWEEN 0.01 AND 0.20",
}


def rows(con, sql):
    cur = con.execute(sql)
    names = [c[0] for c in cur.description]
    return [dict(zip(names, r)) for r in cur.fetchall()]


def add_growth_range(con, tries=400):
    """Bootstrap: redraw each area's sales at random many times and keep the middle 95% of growth results.
    A wide range means few sales or very mixed prices."""
    df = con.execute("""SELECT area_id, bedrooms, sale_date >= getvariable('now_start') AS is_now, price_per_sqm AS p FROM sales
        JOIN sales_growth USING (area_id) WHERE home_type = 'Flat' AND stage = 'Ready' AND bedrooms <> 'Unknown'
        AND sale_date >= getvariable('prev_start') AND sale_date < getvariable('now_end')
        ORDER BY area_id, bedrooms, is_now, transaction_id""").df()
    rng, out = np.random.default_rng(0), []
    for area_id, area in df.groupby("area_id"):
        total, weight = np.zeros(tries), 0
        for _, cell in area.groupby("bedrooms"):
            now, prev = cell.p[cell.is_now].to_numpy(), cell.p[~cell.is_now].to_numpy()
            if min(len(now), len(prev)) < 30:
                continue
            middle = lambda x: np.median(rng.choice(x, (tries, len(x))), axis=1)
            total += (middle(now) / middle(prev) - 1) * len(now)
            weight += len(now)
        low, high = np.percentile(total / weight, [2.5, 97.5])
        out.append((area_id, float(low), float(high)))
    con.execute("CREATE OR REPLACE TABLE growth_range (area_id BIGINT, growth_low DOUBLE, growth_high DOUBLE)")
    con.executemany("INSERT INTO growth_range VALUES (?, ?, ?)", out)
    con.execute("CREATE OR REPLACE TABLE area_summary AS SELECT * FROM area_summary JOIN growth_range USING (area_id)")


def export_site(con):
    """Small summary file for the website. No single deals, only medians and counts."""
    areas = rows(con, """SELECT s.area_id AS id, area, official_name AS official, sales_12m AS sales,
        round(median_price_per_sqm)::INT AS price, round(price_growth, 4) AS growth, round(growth_low, 3) AS low, round(growth_high, 3) AS high, round(gross_yield, 4) AS yield
        FROM area_summary s JOIN read_csv('sql/area_centres.csv') c USING (area_id) ORDER BY sales DESC""")
    if len(areas) != con.execute("SELECT count(*) FROM area_summary").fetchone()[0]:
        raise SystemExit("An area has no centre point. Add it to sql/area_centres.csv.")
    # OpenStreetMap points stay in their own file: their licence differs from the Dubai data licence.
    centres = rows(con, "SELECT area_id AS id, lon, lat FROM read_csv('sql/area_centres.csv') ORDER BY 1")
    (ROOT / "site/data/centres.json").write_text(json.dumps(centres, separators=(",", ":")))
    homes, trend = {}, {}
    for r in rows(con, """SELECT area_id, bedrooms, round(price_aed)::INT AS price, round(annual_rent_aed)::INT AS rent,
            round(price_aed / price_per_sqm)::INT AS sqm, round(gross_yield, 4) AS yield, n_sales, n_rents
            FROM yield_cells ORDER BY area_id, bedrooms = 'Studio' DESC, bedrooms"""):
        homes.setdefault(r.pop("area_id"), []).append(r)
    for r in rows(con, """SELECT area_id, year(sale_date) AS y, round(median(price_per_sqm))::INT AS p FROM sales
            WHERE home_type = 'Flat' AND stage = 'Ready' AND sale_date < getvariable('now_end')
            GROUP BY ALL HAVING count(*) >= 30 ORDER BY 1, 2"""):
        trend.setdefault(r["area_id"], []).append([r["y"], r["p"]])
    for a in areas:
        a["homes"], a["trend"] = homes.get(a["id"], []), trend.get(a["id"], [])
    market = rows(con, """SELECT strftime(month, '%Y-%m') AS m, stage, sales, round(median_price_per_sqm)::INT AS p
        FROM market_monthly WHERE home_type = 'Flat' ORDER BY 1, 2""")
    gap = rows(con, "SELECT strftime(quarter, '%Y-%m') AS q, round(gap, 4) AS gap FROM rent_gap ORDER BY quarter")
    totals = rows(con, """SELECT (SELECT count(*) FROM sales) AS sales, (SELECT count(*) FROM rents) AS rents,
        getvariable('data_date') AS data_date, strftime(getvariable('now_start'), '%B %Y') AS from_month,
        strftime(getvariable('now_end') - INTERVAL 1 DAY, '%B %Y') AS to_month""")[0]
    model = ROOT / "ml/results.json"
    path = ROOT / "site/data/site.json"
    path.write_text(json.dumps({"totals": totals, "areas": areas, "market": market, "gap": gap,
        "model": json.loads(model.read_text()) if model.exists() else None}, separators=(",", ":")))
    print(f"site.json: {len(areas)} areas, {path.stat().st_size / 1e3:.0f} KB")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    con.execute(f"SET memory_limit = '6GB'; SET file_search_path = '{ROOT}'")
    con.execute(f"SET VARIABLE sales_files = '{SALES}'; SET VARIABLE rent_files = '{RENTS}'")
    con.execute((ROOT / "sql/01_clean_sales.sql").read_text())
    con.execute("SET VARIABLE data_date = (SELECT max(sale_date)::VARCHAR FROM sales)")
    con.execute((ROOT / "sql/02_clean_rents.sql").read_text())
    con.execute((ROOT / "sql/03_analysis.sql").read_text())
    add_growth_range(con)

    for table in ("sales", "rents"):
        before = con.execute(f"SELECT count(*) FROM {table}_all").fetchone()[0]
        after = con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
        print(f"{table}: {after:,} kept, {before - after:,} removed as errors ({(before - after) / before:.1%})")

    failed = [name for name, sql in CHECKS.items() if con.execute(sql).fetchone()[0] != 0]
    for name in CHECKS:
        print("FAIL" if name in failed else "ok  ", name)
    if failed:
        raise SystemExit("Checks failed, nothing exported.")

    for name, sql in EXPORTS.items():
        path = OUT / f"{name}.csv"
        con.execute(f"COPY ({sql}) TO '{path}' (HEADER)")
        written = con.execute(f"SELECT count(*) FROM read_csv('{path}')").fetchone()[0]
        expected = con.execute(f"SELECT count(*) FROM ({sql})").fetchone()[0]
        assert written == expected, f"{name}: wrote {written}, expected {expected}"
        print(f"{name}.csv: {written:,} rows, {path.stat().st_size / 1e6:.1f} MB")
    export_site(con)


if __name__ == "__main__":
    main()

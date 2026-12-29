"""Estimates a home's price and checks if the models beat a simple rule.

Trained on sales from 2023 to 2025, tested on 2026, so the test is always the future.
Run after src/build.py: .venv/bin/python ml/price_model.py
"""
from pathlib import Path
import json
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, TargetEncoder

ROOT = Path(__file__).resolve().parent.parent
CATS = ["area_id", "home_type", "stage", "bedrooms"]

df = pd.read_csv(ROOT / "data/processed/fact_sales.csv", parse_dates=["sale_date"])
df = df[(df.sale_date >= "2023-01-01") & (df.bedrooms != "Unknown")].copy()
df["log_size"] = np.log(df.size_sqm)
df["months"] = (df.sale_date.dt.year - 2023) * 12 + df.sale_date.dt.month
train, test = df[df.sale_date < "2026-01-01"], df[df.sale_date >= "2026-01-01"]
target = np.log(train.price_per_sqm)

# Simple rule: size x the area's normal price per sqm in 2025 (same home type and stage).
keys = ["area_id", "home_type", "stage"]
recent = train[train.sale_date >= "2025-01-01"]
rule = test.merge(recent.groupby(keys).price_per_sqm.median().rename("mid").reset_index(), on=keys, how="left").mid
rule = rule.fillna(recent.price_per_sqm.median()).to_numpy()

linear = make_pipeline(
    ColumnTransformer([("c", OneHotEncoder(handle_unknown="ignore", min_frequency=20), CATS),
                       ("n", StandardScaler(), ["log_size", "months"])]), Ridge(alpha=1.0))
forest = make_pipeline(
    ColumnTransformer([("a", TargetEncoder(random_state=0), ["area_id"]),
                       ("c", OneHotEncoder(handle_unknown="ignore"), CATS[1:]),
                       ("n", "passthrough", ["log_size", "months"])]),
    RandomForestRegressor(n_estimators=100, min_samples_leaf=10, max_features=0.5, max_samples=0.5, n_jobs=6, random_state=0))

X = CATS + ["log_size", "months"]
guesses = {"Area median rule": rule}
for name, model in {"Linear regression": linear, "Random forest": forest}.items():
    guesses[name] = np.exp(model.fit(train[X], target).predict(test[X]))

results = []
for name, per_sqm in guesses.items():
    error = np.abs(per_sqm * test.size_sqm.to_numpy() / test.price_aed.to_numpy() - 1)
    results.append({"model": name, "typical_error_pct": round(100 * float(np.median(error)), 1),
                    "within_10_pct": round(100 * float((error <= .10).mean()), 1),
                    "within_20_pct": round(100 * float((error <= .20).mean()), 1)})
print(f"trained on {len(train):,} sales, tested on {len(test):,}")
print(pd.DataFrame(results).to_string(index=False))
(ROOT / "ml/results.json").write_text(json.dumps({"train": len(train), "test": len(test), "results": results}, indent=2))

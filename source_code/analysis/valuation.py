"""
valuation.py - Mô hình định giá cầu thủ (đã bổ sung đặc trưng tuổi & vị trí,
xử lý an toàn khi tập dữ liệu thiếu nhãn ETV).
"""

from __future__ import annotations

import os
import sys
import warnings

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import OUTPUT_DIR, RANDOM_STATE
from database.db_manager import DatabaseManager
from utils.data_cleaning import build_clean_dataframe


def prepare_features(df: pd.DataFrame, numeric_cols: list[str]):
    df_valid = df[df["etv_numeric"].notna() & (df["etv_numeric"] > 0)].copy()
    print(f"[INFO] Cầu thủ có ETV hợp lệ: {len(df_valid)}/{len(df)}")

    if len(df_valid) < 10:
        print("[WARN] Cần tối thiểu 10 cầu thủ có giá trị ETV hợp lệ để huấn luyện mô hình.")
        return None, None, []

    X = df_valid[numeric_cols].copy()

    # One-hot encode primary position so positional value premium is captured
    if "primary_position" in df_valid.columns:
        pos_dummies = pd.get_dummies(df_valid["primary_position"], prefix="pos", dtype=float)
        X = pd.concat([X, pos_dummies], axis=1)

    X = X.fillna(X.median(numeric_only=True)).fillna(0.0)
    X = X.loc[:, X.std(ddof=0) > 0]
    y = df_valid["etv_numeric"].astype(float)
    return X, y, list(X.columns)


def train_and_evaluate(X: pd.DataFrame, y: pd.Series, feature_cols: list[str]):
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=RANDOM_STATE
    )
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    models = {
        "Random Forest": RandomForestRegressor(n_estimators=120, max_depth=10, random_state=RANDOM_STATE),
        "Gradient Boosting": GradientBoostingRegressor(n_estimators=100, max_depth=4, random_state=RANDOM_STATE),
        "Ridge Regression": Ridge(alpha=1.0),
    }

    results = {}
    best_model = None
    best_r2 = -float("inf")

    for name, model in models.items():
        if "Ridge" in name:
            model.fit(X_train_scaled, y_train)
            y_pred = model.predict(X_test_scaled)
        else:
            model.fit(X_train, y_train)
            y_pred = model.predict(X_test)

        r2 = float(r2_score(y_test, y_pred))
        mae = float(mean_absolute_error(y_test, y_pred))
        rmse = float(np.sqrt(mean_squared_error(y_test, y_pred)))
        results[name] = {"R2": r2, "MAE": mae, "RMSE": rmse}
        print(f"  {name}: R2={r2:.4f} | MAE=€{mae:,.0f} | RMSE=€{rmse:,.0f}")

        if r2 > best_r2:
            best_r2 = r2
            best_model = (name, model)

    rf_model = models["Random Forest"]
    feature_importance = pd.DataFrame(
        {"feature": feature_cols, "importance": rf_model.feature_importances_}
    ).sort_values("importance", ascending=False)

    return results, feature_importance, best_model


def plot_results(results: dict, feature_importance: pd.DataFrame) -> None:
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    fig, axes = plt.subplots(1, 3, figsize=(15, 5))
    fig.suptitle("So sánh mô hình định giá cầu thủ", fontsize=14, fontweight="bold")
    for idx, metric in enumerate(["R2", "MAE", "RMSE"]):
        vals = [results[m][metric] for m in results]
        axes[idx].bar(list(results.keys()), vals, color=["#00FF87", "#38003C", "#FF2882"])
        axes[idx].set_title(metric)
    plt.tight_layout()
    plt.savefig(os.path.join(OUTPUT_DIR, "model_comparison.png"), dpi=150, bbox_inches="tight")
    plt.close()

    top = feature_importance.head(min(20, len(feature_importance)))
    fig, ax = plt.subplots(figsize=(10, 8))
    ax.barh(range(len(top)), top["importance"].values, color="#38003C")
    ax.set_yticks(range(len(top)))
    ax.set_yticklabels(top["feature"].values, fontsize=9)
    ax.invert_yaxis()
    ax.set_title("Top Feature Importance (Random Forest)", fontweight="bold")
    plt.tight_layout()
    plt.savefig(os.path.join(OUTPUT_DIR, "feature_importance.png"), dpi=150, bbox_inches="tight")
    plt.close()


def main():
    with DatabaseManager() as db:
        players = db.get_all_players(normalized=True)
    df, numeric_cols = build_clean_dataframe(players, include_age=True, min_valid_ratio=0.3)
    X, y, feature_cols = prepare_features(df, numeric_cols)
    if X is None:
        return None

    results, feature_importance, best_model = train_and_evaluate(X, y, feature_cols)
    plot_results(results, feature_importance)
    feature_importance.to_csv(
        os.path.join(OUTPUT_DIR, "feature_importance.csv"), index=False, encoding="utf-8-sig"
    )
    print(f"[OK] Best model: {best_model[0]}")
    return results, feature_importance


if __name__ == "__main__":
    main()

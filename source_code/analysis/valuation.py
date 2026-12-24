"""Compare three ETV regressors with grouped cross-validation and a held-out test set."""

from __future__ import annotations

import os
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, cross_validate
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import OUTPUT_DIR, RANDOM_STATE
from database.db_manager import DatabaseManager

NUMERIC_FEATURES = [
    "age",
    "standard_minutes",
    "standard_games_starts",
    "standard_goals_pens_per90",
    "standard_assists_per90",
    "standard_npxg_per90",
    "standard_xg_assist_per90",
    "standard_progressive_carries",
    "standard_progressive_passes",
    "standard_progressive_passes_received",
]
POSITION = "primary_position"
SCORING = {"MAE": "neg_mean_absolute_error", "RMSE": "neg_root_mean_squared_error", "R2": "r2"}


def make_pipeline(model):
    numeric_steps = [("impute", SimpleImputer(strategy="median", keep_empty_features=True))]
    if isinstance(model, Ridge):
        numeric_steps.append(("scale", StandardScaler()))
    preprocess = ColumnTransformer(
        [
            ("numeric", Pipeline(numeric_steps), NUMERIC_FEATURES),
            ("position", OneHotEncoder(handle_unknown="ignore", sparse_output=False), [POSITION]),
        ],
        verbose_feature_names_out=False,
    )
    return Pipeline([("preprocess", preprocess), ("regressor", model)])


def model_inputs(players):
    df = pd.DataFrame(players, columns=[*NUMERIC_FEATURES, POSITION])
    X = df[NUMERIC_FEATURES].astype(float)
    X[POSITION] = df[POSITION].fillna("N/a")
    return X


def prepare_features(players):
    df = pd.DataFrame(players, columns=["player_name", "etv_numeric"])
    valid = df["etv_numeric"].gt(0) & df["player_name"].ne("")
    X = model_inputs(players).loc[valid]
    return X, df.loc[valid, "etv_numeric"].astype(float), df.loc[valid, "player_name"].str.casefold()


def valuation_models():
    return {
        "Random Forest": RandomForestRegressor(n_estimators=120, max_depth=10, random_state=RANDOM_STATE),
        "Gradient Boosting": GradientBoostingRegressor(n_estimators=100, max_depth=4, random_state=RANDOM_STATE),
        "Ridge Regression": Ridge(alpha=1.0),
    }


def split_for_evaluation(groups):
    holdout = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=RANDOM_STATE)
    train, test = next(holdout.split(groups, groups=groups))
    train_groups = groups.iloc[train]
    folds = GroupKFold(n_splits=min(5, train_groups.nunique() // 2))
    return train, test, list(folds.split(train_groups, groups=train_groups))


def train_and_evaluate(X, y, groups):
    train, test, folds = split_for_evaluation(groups)
    X_train, X_test = X.iloc[train], X.iloc[test]
    y_train, y_test = y.iloc[train], y.iloc[test]
    results = []
    pipelines = {}
    for name, model in valuation_models().items():
        pipeline = make_pipeline(model)
        scores = cross_validate(pipeline, X_train, y_train, cv=folds, scoring=SCORING, error_score="raise")
        row = {
            "model": name,
            "cv_folds": len(folds),
            "train_rows": len(train),
            "holdout_rows": len(test),
        }
        for metric in SCORING:
            values = scores[f"test_{metric}"]
            if metric != "R2":
                values = -values
            row[f"cv_{metric}_mean"] = values.mean()
            row[f"cv_{metric}_std"] = values.std()

        pipelines[name] = pipeline.fit(X_train, y_train)
        results.append(row)

    comparison = pd.DataFrame(results).sort_values("cv_MAE_mean", ignore_index=True)
    for i, row in comparison.iterrows():
        prediction = pipelines[row["model"]].predict(X_test)
        comparison.loc[i, "holdout_MAE"] = mean_absolute_error(y_test, prediction)
        comparison.loc[i, "holdout_RMSE"] = np.sqrt(mean_squared_error(y_test, prediction))
        comparison.loc[i, "holdout_R2"] = r2_score(y_test, prediction)

    forest = pipelines["Random Forest"]
    importance = pd.DataFrame({
        "feature": forest["preprocess"].get_feature_names_out(),
        "importance": forest["regressor"].feature_importances_,
    }).sort_values("importance", ascending=False)
    return comparison, importance


def plot_results(comparison, importance):
    fig, axes = plt.subplots(1, 3, figsize=(15, 5), layout="constrained")
    fig.suptitle("So sánh định giá trên tập giữ lại", fontsize=14, fontweight="bold")
    names = comparison["model"].str.replace(" ", "\n", n=1)
    for ax, (metric, label, scale) in zip(axes, [("MAE", "MAE (triệu EUR)", 1e6),
                                                 ("RMSE", "RMSE (triệu EUR)", 1e6),
                                                 ("R2", "R²", 1)]):
        ax.bar(names, comparison[f"holdout_{metric}"] / scale, color="#38003C")
        ax.axhline(0, color="#777777", linewidth=0.8)
        ax.set_ylabel(label)
    fig.savefig(os.path.join(OUTPUT_DIR, "model_comparison.png"), dpi=150)
    plt.close(fig)

    top = importance.head(15).sort_values("importance")
    fig, ax = plt.subplots(figsize=(10, 7), layout="constrained")
    ax.barh(top["feature"], top["importance"], color="#38003C")
    ax.set_title("Độ quan trọng đặc trưng của Random Forest")
    ax.set_xlabel("Tỷ trọng giảm sai số trong cây")
    fig.savefig(os.path.join(OUTPUT_DIR, "feature_importance.png"), dpi=150)
    plt.close(fig)


def main():
    with DatabaseManager() as db:
        players = db.get_all_players(normalized=True)
    X, y, groups = prepare_features(players)
    print(f"[INFO] Bản ghi có ETV hợp lệ: {len(y)}/{len(players)}")
    if groups.nunique() < 10:
        print("[WARN] Cần ETV của ít nhất 10 cầu thủ để đánh giá mô hình.")
        return None

    comparison, importance = train_and_evaluate(X, y, groups)
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    comparison.to_csv(os.path.join(OUTPUT_DIR, "model_comparison.csv"), index=False, encoding="utf-8-sig")
    importance.to_csv(os.path.join(OUTPUT_DIR, "feature_importance.csv"), index=False, encoding="utf-8-sig")
    plot_results(comparison, importance)
    for row in comparison.to_dict("records"):
        print(f"  {row['model']}: CV MAE=€{row['cv_MAE_mean']:,.0f} | "
              f"Holdout MAE=€{row['holdout_MAE']:,.0f} | RMSE=€{row['holdout_RMSE']:,.0f} | "
              f"R²={row['holdout_R2']:.4f}")
    print(f"[OK] Mô hình được chọn theo MAE kiểm định chéo: {comparison.iloc[0]['model']}")
    return comparison, importance


if __name__ == "__main__":
    sys.exit(0 if main() is not None else 1)

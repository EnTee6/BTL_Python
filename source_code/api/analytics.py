"""JSON views over the same analysis functions used by the offline pipeline."""

import csv
import math
from pathlib import Path

import pandas as pd
from flask import Blueprint, jsonify, request

from analysis.clustering import InsufficientClusteringData, calculate_clustering
from analysis.statistics import summarize_teams
from analysis.valuation import make_pipeline, model_inputs, prepare_features, train_and_evaluate, valuation_models
from config import OUTPUT_DIR
from utils.data_cleaning import normalize_player_record, parse_numeric

analytics = Blueprint("analytics", __name__, url_prefix="/api/analysis")

SIMULATION_DEFAULTS = {
    "age": 25, "minutesPct": 50, "goalsPer90": 0, "assistsPer90": 0,
    "shotsPer90": 0, "plusMinusPer90": 0, "crosses": 0,
}


def request_players():
    body = request.get_json(silent=True)
    players = body.get("players") if isinstance(body, dict) else None
    if not isinstance(players, list):
        raise ValueError("Payload phải chứa mảng players.")
    for player in players:
        if not isinstance(player, dict) or any(
            not isinstance(player.get(key), str) or not player[key].strip()
            for key in ("player_name", "club")
        ):
            raise ValueError("Mỗi bản ghi cần tên cầu thủ và CLB.")
    rows = []
    for i, player in enumerate(players):
        normalized = normalize_player_record(player)
        normalized["id"] = str(player["id"]) if isinstance(player.get("id"), (str, int)) else str(i)
        rows.append(normalized)
    return body, rows


def reference_estimate(position, age, minutesPct, goalsPer90, assistsPer90, shotsPer90, plusMinusPer90, crosses):
    position_factor = {"FW": 1.28, "MF": 1.12, "DF": 0.94, "GK": 0.82}.get(position, 1.0)
    age_factor = 1.24 - max(0, 21 - age) * 0.04 if age <= 24 else max(0.32, 1.24 - (age - 24) * 0.085)
    minutes_base = 8 + min(100, max(0, minutesPct)) * 0.34
    contribution = (goalsPer90 * 38 + assistsPer90 * 32 + shotsPer90 * 4.2
                    + max(-1, min(2.5, plusMinusPer90)) * 7.5 + min(120, max(0, crosses)) * 0.06)
    return math.floor(max(2.5, (minutes_base + contribution) * age_factor * position_factor) * 1_000_000 + 0.5)


@analytics.post("/simulation")
def simulation():
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get("position"), str):
        return jsonify(error="Thiếu thông số mô phỏng."), 400
    inputs = {key: parse_numeric(body.get(key)) for key in SIMULATION_DEFAULTS}
    if any(value is None or abs(value) > 1_000_000 for value in inputs.values()):
        return jsonify(error="Thông số mô phỏng không hợp lệ."), 400
    position = body["position"].split(",")[0].strip().upper()
    return jsonify(estimatedEtv=reference_estimate(position, **inputs))


@analytics.post("/teams")
def team_statistics():
    try:
        _, players = request_players()
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    return jsonify(summarize_teams(players))


def reference_importance():
    path = Path(OUTPUT_DIR) / "feature_importance.csv"
    if not path.is_file():
        return []
    with path.open(encoding="utf-8-sig", newline="") as file:
        return [{"feature": row["feature"], "importance": float(row["importance"])}
                for row in csv.DictReader(file)]


def reference_predictions(players):
    field_names = {
        "age": "age", "minutesPct": "playing_time_minutes_pct",
        "goalsPer90": "standard_goals_per90", "assistsPer90": "standard_assists_per90",
        "shotsPer90": "shooting_shots_per90", "plusMinusPer90": "playing_time_plus_minus_per90",
        "crosses": "misc_crosses",
    }
    for row in players:
        inputs = {
            key: row[field_names[key]] if row.get(field_names[key]) is not None else default
            for key, default in SIMULATION_DEFAULTS.items()
        }
        yield reference_estimate(row["primary_position"], **inputs)


@analytics.post("/valuation")
def valuation():
    try:
        _, players = request_players()
    except ValueError as exc:
        return jsonify(error=str(exc)), 400

    X, y, groups = prepare_features(players)
    metrics = []
    mode = "reference"
    holdout_rows = 0
    if groups.nunique() >= 10:
        comparison, importance = train_and_evaluate(X, y, groups)
        selected = comparison.iloc[0]
        model = make_pipeline(valuation_models()[selected["model"]]).fit(X, y)
        estimates = model.predict(model_inputs(players)).clip(0, None)
        metrics = [
            {"model": row["model"], "r2": row["holdout_R2"], "mae": row["holdout_MAE"],
             "rmse": row["holdout_RMSE"], "cvMae": row["cv_MAE_mean"]}
            for row in comparison.to_dict("records")
        ]
        holdout_rows = int(selected["holdout_rows"])
        feature_importance = importance.to_dict("records")
        mode = "trained"
    else:
        estimates = reference_predictions(players)
        feature_importance = reference_importance()

    predictions = []
    for row, estimate in zip(players, estimates):
        actual = row["etv_numeric"] if row["etv_numeric"] and row["etv_numeric"] > 0 else None
        estimate = round(float(estimate))
        predictions.append({
            "id": row["id"], "playerName": row["player_name"], "club": row["club"],
            "position": row["position"], "age": row["age"], "actualEtv": actual,
            "estimatedEtv": estimate, "delta": estimate - actual if actual is not None else None,
        })
    return jsonify(mode=mode, validEtvCount=len(y), totalPlayers=len(players), holdoutRows=holdout_rows,
                   modelComparison=metrics, featureImportance=feature_importance, predictions=predictions)


@analytics.post("/clustering")
def clustering():
    try:
        body, players = request_players()
        k = body.get("k")
        if k is not None and (type(k) is not int or not 2 <= k <= 15):
            raise ValueError("K phải là số nguyên từ 2 đến 15.")
    except ValueError as exc:
        return jsonify(error=str(exc)), 400

    try:
        result = calculate_clustering(players, k)
    except InsufficientClusteringData as exc:
        return jsonify(ready=False, reason=str(exc))

    points = [
        {
            "id": player["id"], "playerName": player["player_name"], "club": player["club"],
            "position": player["position"], "primaryPosition": player["primary_position"],
            "goals": player.get("standard_goals") or 0, "assists": player.get("standard_assists") or 0,
            "minutes": player.get("standard_minutes") or 0, "age": player["age"],
            "cluster": row["cluster"], "pc1": row["pc1"], "pc2": row["pc2"], "pc3": row.get("pc3", 0),
        }
        for player, row in zip(players, result.points.to_dict("records"))
    ]
    profiles = []
    by_cluster = pd.DataFrame(points).groupby("cluster")
    for cluster, group in by_cluster:
        stats = result.profiles.loc[cluster]
        mean_age = group["age"].mean() if group["age"].notna().any() else None
        profiles.append({
            "cluster": int(cluster), "count": int(stats["player_count"]), "label": f"Cụm {cluster}",
            "dominantPosition": stats["dominant_position"], "avgAge": round(mean_age, 1) if mean_age is not None else None,
            "avgMinutes": round(float(stats["minutes_mean"]), 1) if pd.notna(stats["minutes_mean"]) else None,
            "avgGoals": round(group["goals"].mean(), 2), "avgAssists": round(group["assists"].mean(), 2),
            "topPlayers": group.nlargest(3, "minutes")["playerName"].tolist(),
        })
    explained = [round(float(ratio) * 100, 2) for ratio in result.explained]
    return jsonify(
        ready=True, kRange=result.trials[["k", "inertia", "silhouette"]].to_dict("records"),
        optimalK=result.optimal_k, activeK=result.active_k, usedFeatures=result.features,
        explainedVariance=explained + [0] * (3 - len(explained)), points=points, profiles=profiles,
    )

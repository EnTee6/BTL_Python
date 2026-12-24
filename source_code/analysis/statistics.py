"""
statistics.py - Phân tích thống kê cầu thủ theo đội (đã chuẩn hoá schema).
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import OUTPUT_DIR
from database.db_manager import DatabaseManager
from utils.data_cleaning import build_clean_dataframe

KEY_ATTACK_STATS = [
    "standard_goals",
    "standard_assists",
    "standard_goals_assists",
    "standard_goals_per90",
    "shooting_shots_on_target",
    "playing_time_plus_minus_per90",
]


with Path(__file__).with_name("metric_catalog.json").open(encoding="utf-8") as catalog:
    METRICS = {metric["key"]: metric for metric in json.load(catalog)}


def summarize_teams(players):
    df, numeric_cols = build_clean_dataframe(players, include_age=False, min_valid_ratio=0.2)
    if df.empty:
        return {"rows": [], "bestPerStat": []}

    rows = []
    for club, team in df.groupby("club", sort=True):
        metrics = {}
        for column in numeric_cols:
            values = team[column].dropna()
            n = len(values)
            if not n:
                continue
            metrics[column] = {
                "mean": round(float(values.mean()), 2),
                "median": round(float(values.median()), 2),
                "std": round(float(values.std(ddof=1)), 2) if n > 1 else 0.0,
                "min": float(values.min()),
                "max": float(values.max()),
                "sum": round(float(values.sum()), 2),
                "validCount": n,
            }
        rows.append({"club": club, "playerCount": len(team), "metrics": metrics})

    best = []
    for column in numeric_cols:
        metric = METRICS.get(column, {})
        candidates = [(row["club"], row["metrics"][column]["mean"])
                      for row in rows if column in row["metrics"]]
        rank = max if metric.get("higherIsBetter", True) else min
        best_team, best_value = rank(candidates, key=lambda item: item[1])
        best.append({
            "statistic": column,
            "label": metric.get("label", column.replace("_", " ")),
            "category": metric.get("category", "standard"),
            "bestTeam": best_team,
            "bestValue": best_value,
            "format": metric.get("format", "dec2"),
        })
    return {"rows": rows, "bestPerStat": best}


def statistics_tables(summary):
    columns = [metric["statistic"] for metric in summary["bestPerStat"]]
    team_rows = []
    for row in summary["rows"]:
        flat = {"club": row["club"], "num_players": row["playerCount"]}
        for column in columns:
            for stat in ("mean", "median", "std"):
                flat[f"{column}_{stat}"] = row["metrics"].get(column, {}).get(stat)
        team_rows.append(flat)

    best = [
        {"statistic": row["statistic"], "best_team": row["bestTeam"], "best_value": row["bestValue"]}
        for row in summary["bestPerStat"]
    ]
    return pd.DataFrame(team_rows), pd.DataFrame(best, columns=["statistic", "best_team", "best_value"])


def evaluate_best_team(best_teams_df: pd.DataFrame, stats_df: pd.DataFrame) -> str | None:
    if best_teams_df.empty:
        print("[WARN] Không đủ dữ liệu để đánh giá đội dẫn đầu.")
        return None

    unique_clubs = stats_df["club"].nunique()
    if unique_clubs < 2:
        only_club = stats_df["club"].iloc[0]
        print(
            f"\n[NOTE] Dataset hiện chỉ chứa 1 CLB ({only_club}). "
            "Cần nạp thêm các CLB khác để so sánh xếp hạng toàn giải."
        )
        return only_club

    team_wins = best_teams_df["best_team"].value_counts()
    print("\nSố chỉ số dẫn đầu theo CLB:")
    for team, count in team_wins.items():
        print(f"  - {team}: {count} chỉ số")

    relevant = best_teams_df[best_teams_df["statistic"].isin(KEY_ATTACK_STATS)]
    if not relevant.empty:
        print("\nNhóm chỉ số Tấn công & Tác động:")
        for _, row in relevant.iterrows():
            print(f"  - {row['statistic']}: {row['best_team']} ({row['best_value']})")

    return str(team_wins.index[0])


def main():
    with DatabaseManager() as db:
        players = db.get_all_players()
    summary = summarize_teams(players)
    if not summary["rows"]:
        print("[ERROR] Không có dữ liệu trong database.")
        return None

    stats_df, best_teams_df = statistics_tables(summary)
    print(f"[INFO] Đã tải {len(players)} bản ghi với {len(best_teams_df)} chỉ số hợp lệ")
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    stats_df.to_csv(os.path.join(OUTPUT_DIR, "team_statistics.csv"), index=False, encoding="utf-8-sig")
    best_teams_df.to_csv(os.path.join(OUTPUT_DIR, "best_teams_per_stat.csv"), index=False, encoding="utf-8-sig")
    evaluate_best_team(best_teams_df, stats_df)
    return stats_df, best_teams_df


if __name__ == "__main__":
    sys.exit(0 if main() is not None else 1)

"""
statistics.py - Phân tích thống kê cầu thủ theo đội (đã chuẩn hoá schema).
"""

from __future__ import annotations

import os
import sys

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


def load_data():
    with DatabaseManager() as db:
        players = db.get_all_players(normalized=True)
    if not players:
        print("[ERROR] Không có dữ liệu trong database.")
        return None, []
    df, numeric_cols = build_clean_dataframe(players, include_age=False, min_valid_ratio=0.2)
    print(f"[INFO] Đã tải {len(df)} cầu thủ với {len(numeric_cols)} chỉ số hợp lệ")
    return df, numeric_cols


def calculate_team_statistics(df: pd.DataFrame, numeric_cols: list[str]) -> pd.DataFrame:
    results = []
    for team in sorted(df["club"].dropna().unique()):
        team_data = df[df["club"] == team]
        team_stats = {"club": team, "num_players": len(team_data)}

        for col in numeric_cols:
            values = team_data[col].dropna()
            if len(values) > 0:
                team_stats[f"{col}_mean"] = round(float(values.mean()), 2)
                team_stats[f"{col}_median"] = round(float(values.median()), 2)
                team_stats[f"{col}_std"] = round(float(values.std(ddof=1)) if len(values) > 1 else 0.0, 2)
            else:
                team_stats[f"{col}_mean"] = None
                team_stats[f"{col}_median"] = None
                team_stats[f"{col}_std"] = None
        results.append(team_stats)
    return pd.DataFrame(results)


def find_best_teams(stats_df: pd.DataFrame, numeric_cols: list[str]) -> pd.DataFrame:
    best_teams = []
    for col in numeric_cols:
        mean_col = f"{col}_mean"
        if mean_col not in stats_df.columns:
            continue
        series = pd.to_numeric(stats_df[mean_col], errors="coerce")
        if series.notna().any():
            best_idx = series.idxmax()
            best_teams.append(
                {
                    "statistic": col,
                    "best_team": stats_df.loc[best_idx, "club"],
                    "best_value": stats_df.loc[best_idx, mean_col],
                }
            )
    return pd.DataFrame(best_teams)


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
    df, numeric_cols = load_data()
    if df is None or df.empty:
        return None

    stats_df = calculate_team_statistics(df, numeric_cols)
    best_teams_df = find_best_teams(stats_df, numeric_cols)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    stats_df.to_csv(os.path.join(OUTPUT_DIR, "team_statistics.csv"), index=False, encoding="utf-8-sig")
    best_teams_df.to_csv(os.path.join(OUTPUT_DIR, "best_teams_per_stat.csv"), index=False, encoding="utf-8-sig")
    evaluate_best_team(best_teams_df, stats_df)
    return stats_df, best_teams_df


if __name__ == "__main__":
    main()

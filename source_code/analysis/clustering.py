"""
clustering.py - Phân cụm cầu thủ bằng K-means và PCA (tự động giới hạn K theo cỡ mẫu
và sinh hồ sơ diễn giải động theo trung bình chỉ số từng cụm).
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
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import KMEANS_K_RANGE, OUTPUT_DIR, PCA_COMPONENTS_2D, PCA_COMPONENTS_3D, RANDOM_STATE
from database.db_manager import DatabaseManager
from utils.data_cleaning import build_clean_dataframe


def load_and_prepare_data():
    with DatabaseManager() as db:
        players = db.get_all_players(normalized=True)
    if not players:
        return pd.DataFrame(), None, []

    df, numeric_cols = build_clean_dataframe(players, include_age=True, min_valid_ratio=0.3)
    X = df[numeric_cols].copy()
    X = X.fillna(X.median(numeric_only=True)).fillna(0.0)
    X = X.loc[:, X.std(ddof=0) > 0]
    numeric_cols = list(X.columns)

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    return df, X_scaled, numeric_cols


def find_optimal_k(X_scaled: np.ndarray):
    n_samples = len(X_scaled)
    max_k = min(max(KMEANS_K_RANGE), n_samples - 1)
    k_range = list(range(2, max(3, max_k + 1)))

    inertias = []
    silhouette_scores = []
    for k in k_range:
        kmeans = KMeans(n_clusters=k, random_state=RANDOM_STATE, n_init=10, max_iter=300)
        labels = kmeans.fit_predict(X_scaled)
        inertias.append(float(kmeans.inertia_))
        silhouette_scores.append(float(silhouette_score(X_scaled, labels)))

    optimal_k = k_range[int(np.argmax(silhouette_scores))]
    return k_range, inertias, silhouette_scores, optimal_k


def describe_cluster_dynamically(cluster_df: pd.DataFrame) -> str:
    dominant_pos = (
        cluster_df["primary_position"].mode().iloc[0]
        if "primary_position" in cluster_df.columns and not cluster_df["primary_position"].dropna().empty
        else "N/a"
    )
    avg_goals = cluster_df["standard_goals"].mean() if "standard_goals" in cluster_df.columns else 0
    avg_mins = cluster_df["standard_minutes"].mean() if "standard_minutes" in cluster_df.columns else 0
    if dominant_pos == "GK":
        return "Nhóm Thủ môn"
    if avg_goals >= 10:
        return "Nhóm Tấn công chủ lực"
    if avg_mins >= 2200:
        return "Nhóm Trụ cột đá chính"
    return "Nhóm Xoay tua / Dự bị chiến thuật"


def main():
    df, X_scaled, numeric_cols = load_and_prepare_data()
    if X_scaled is None or len(X_scaled) < 4:
        print("[ERROR] Cần tối thiểu 4 cầu thủ để chạy phân cụm K-Means.")
        return None

    k_range, inertias, silhouette_scores, optimal_k = find_optimal_k(X_scaled)
    kmeans = KMeans(n_clusters=optimal_k, random_state=RANDOM_STATE, n_init=10, max_iter=300)
    labels = kmeans.fit_predict(X_scaled)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    df_result = df.copy()
    df_result["cluster"] = labels

    print(f"[OK] Optimal K={optimal_k} (Silhouette={max(silhouette_scores):.4f})")
    for c in range(optimal_k):
        sub = df_result[df_result["cluster"] == c]
        profile = describe_cluster_dynamically(sub)
        print(f"  Cụm {c} ({len(sub)} cầu thủ) — {profile}: {', '.join(sub['player_name'].head(5))}")

    # Save PCA plots
    if X_scaled.shape[1] >= PCA_COMPONENTS_2D:
        pca2 = PCA(n_components=PCA_COMPONENTS_2D)
        coords2 = pca2.fit_transform(X_scaled)
        fig, ax = plt.subplots(figsize=(10, 7))
        for c in range(optimal_k):
            mask = labels == c
            ax.scatter(coords2[mask, 0], coords2[mask, 1], label=f"Cụm {c} ({mask.sum()})", s=65, alpha=0.8)
        ax.legend()
        ax.set_title("PCA 2D Scatter Plot")
        plt.tight_layout()
        plt.savefig(os.path.join(OUTPUT_DIR, "pca_2d_scatter.png"), dpi=150)
        plt.close()

    if X_scaled.shape[1] >= PCA_COMPONENTS_3D and len(X_scaled) >= 3:
        pca3 = PCA(n_components=PCA_COMPONENTS_3D)
        coords3 = pca3.fit_transform(X_scaled)
        fig = plt.figure(figsize=(10, 8))
        ax = fig.add_subplot(111, projection="3d")
        for c in range(optimal_k):
            mask = labels == c
            ax.scatter(coords3[mask, 0], coords3[mask, 1], coords3[mask, 2], label=f"Cụm {c}")
        ax.legend()
        ax.set_title("PCA 3D Scatter Plot")
        plt.tight_layout()
        plt.savefig(os.path.join(OUTPUT_DIR, "pca_3d_scatter.png"), dpi=150)
        plt.close()

    cols_to_save = [c for c in ["player_name", "club", "position", "cluster"] if c in df_result.columns]
    df_result[cols_to_save].to_csv(
        os.path.join(OUTPUT_DIR, "player_clusters.csv"), index=False, encoding="utf-8-sig"
    )
    return df_result


if __name__ == "__main__":
    main()

"""Cluster player-club records on per-90 metrics and project the clusters with PCA."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import KMEANS_K_RANGE, OUTPUT_DIR, PCA_COMPONENTS_2D, PCA_COMPONENTS_3D, RANDOM_STATE
from database.db_manager import DatabaseManager

EXPECTED_RATES = ["standard_npxg_per90", "standard_xg_assist_per90"]
PROGRESSION_TOTALS = [
    "standard_progressive_carries",
    "standard_progressive_passes",
    "standard_progressive_passes_received",
]


BASIC_TOTALS = {
    "standard_goals_per90": "standard_goals",
    "standard_assists_per90": "standard_assists",
    "shooting_shots_per90": "shooting_shots",
}


def usable_rates(rates):
    return rates.loc[:, (rates.notna().mean() >= 0.3) & (rates.nunique() > 1)]


def prepare_clustering_features(players):
    columns = ["standard_minutes", *EXPECTED_RATES, *PROGRESSION_TOTALS]
    available = players.reindex(columns=columns).astype(float)
    minutes = available["standard_minutes"].where(available["standard_minutes"] > 0)
    rates = available[EXPECTED_RATES].copy()
    for col in PROGRESSION_TOTALS:
        rates[f"{col}_per90"] = available[col].div(minutes) * 90
    features = usable_rates(rates)
    if features.shape[1] >= PCA_COMPONENTS_2D:
        return features

    # Imported CSVs can have basic match counts without xG or progression data.
    basic = players.reindex(columns=[*BASIC_TOTALS, *BASIC_TOTALS.values()]).astype(float)
    for rate, total in BASIC_TOTALS.items():
        rates[rate] = basic[rate].fillna(basic[total].div(minutes) * 90)
    return usable_rates(rates)


class InsufficientClusteringData(ValueError):
    pass


@dataclass
class ClusteringAnalysis:
    trials: pd.DataFrame
    points: pd.DataFrame
    profiles: pd.DataFrame
    features: list[str]
    explained: np.ndarray
    optimal_k: int
    active_k: int


def make_kmeans(k):
    return KMeans(n_clusters=k, random_state=RANDOM_STATE, n_init=10, max_iter=300)


def find_optimal_k(scaled):
    max_k = min(len(scaled) - 1, len(np.unique(scaled, axis=0)))
    trials = []
    best_labels = None
    best_silhouette = -np.inf
    for k in KMEANS_K_RANGE:
        if k > max_k:
            break
        model = make_kmeans(k)
        labels = model.fit_predict(scaled)
        if len(np.unique(labels)) != k:
            continue
        score = silhouette_score(scaled, labels)
        trials.append({"k": k, "inertia": model.inertia_, "silhouette": score})
        if score > best_silhouette:
            best_silhouette = score
            best_labels = labels

    return pd.DataFrame(trials), best_labels


def plot_k_selection(trials, optimal_k):
    fig, axes = plt.subplots(1, 2, figsize=(11, 4), layout="constrained")
    for ax, column, label in zip(axes, ["inertia", "silhouette"], ["Inertia", "Silhouette"]):
        ax.plot(trials["k"], trials[column], marker="o", color="#38003C")
        ax.axvline(optimal_k, color="#D21F6D", linestyle="--", label=f"K = {optimal_k}")
        ax.set(xlabel="Số cụm K", ylabel=label, xticks=trials["k"])
        ax.legend()
    fig.savefig(os.path.join(OUTPUT_DIR, "elbow_silhouette.png"), dpi=150)
    plt.close(fig)


def plot_pca(coords, explained, labels, dimensions):
    subplot_kw = {"projection": "3d"} if dimensions == 3 else {}
    fig, ax = plt.subplots(figsize=(10, 7), subplot_kw=subplot_kw, layout="constrained")
    for cluster in np.unique(labels):
        mask = labels == cluster
        ax.scatter(*coords[mask, :dimensions].T, s=19, alpha=0.65,
                   label=f"Cụm {cluster} ({mask.sum()})")
    axis_labels = [f"PC{i + 1} ({ratio:.1%})" for i, ratio in enumerate(explained)]
    ax.set(xlabel=axis_labels[0], ylabel=axis_labels[1], title=f"PCA {dimensions}D")
    if dimensions == 3:
        ax.set_zlabel(axis_labels[2])
    ax.legend()
    fig.savefig(os.path.join(OUTPUT_DIR, f"pca_{dimensions}d_scatter.png"), dpi=150)
    plt.close(fig)


def calculate_clustering(players, requested_k=None):
    players = pd.DataFrame(players)
    if len(players) < 4:
        raise InsufficientClusteringData("Cần ít nhất 4 bản ghi để phân cụm.")
    features = prepare_clustering_features(players)
    if features.shape[1] < PCA_COMPONENTS_2D:
        raise InsufficientClusteringData("Cần ít nhất 2 chỉ số mỗi 90 phút có phương sai dương.")

    scaled = StandardScaler().fit_transform(features.fillna(features.median()))
    trials, labels = find_optimal_k(scaled)
    if labels is None:
        raise InsufficientClusteringData("Không tìm được cách phân cụm có Silhouette hợp lệ.")

    optimal_k = int(trials.loc[trials["silhouette"].idxmax(), "k"])
    trials["selected"] = trials["k"].eq(optimal_k)
    active_k = requested_k if requested_k in set(trials["k"]) else optimal_k
    if active_k != optimal_k:
        labels = make_kmeans(active_k).fit_predict(scaled)
    pca = PCA(n_components=min(PCA_COMPONENTS_3D, scaled.shape[1]), svd_solver="full")
    coords = pca.fit_transform(scaled)
    result = players[["player_name", "club", "position"]].assign(cluster=labels)
    for i, coordinate in enumerate(coords.T, start=1):
        result[f"pc{i}"] = coordinate

    profiles_data = features.assign(
        cluster=labels,
        standard_minutes=players["standard_minutes"],
        primary_position=players["primary_position"],
    )
    by_cluster = profiles_data.groupby("cluster")
    profiles = by_cluster.size().rename("player_count").to_frame()
    profiles["dominant_position"] = by_cluster["primary_position"].agg(lambda pos: pos.mode().iloc[0])
    profiles["minutes_mean"] = by_cluster["standard_minutes"].mean()
    profiles = profiles.join(by_cluster[list(features.columns)].mean().add_suffix("_mean"))

    return ClusteringAnalysis(
        trials, result, profiles, list(features.columns), pca.explained_variance_ratio_, optimal_k, active_k,
    )


def main():
    with DatabaseManager() as db:
        players = db.get_all_players(normalized=True)
    try:
        analysis = calculate_clustering(players)
    except InsufficientClusteringData as exc:
        print(f"[ERROR] {exc}")
        return None

    trials, result, profiles = analysis.trials, analysis.points, analysis.profiles
    coords = result.filter(regex=r"^pc[1-3]$").to_numpy()
    labels = result["cluster"].to_numpy()
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    trials.to_csv(os.path.join(OUTPUT_DIR, "clustering_metrics.csv"), index=False, encoding="utf-8-sig")
    result.to_csv(os.path.join(OUTPUT_DIR, "player_clusters.csv"), index=False, encoding="utf-8-sig")
    profiles.to_csv(os.path.join(OUTPUT_DIR, "cluster_profiles.csv"), encoding="utf-8-sig")
    plot_k_selection(trials, analysis.optimal_k)
    plot_pca(coords, analysis.explained, labels, PCA_COMPONENTS_2D)
    if coords.shape[1] == PCA_COMPONENTS_3D:
        plot_pca(coords, analysis.explained, labels, PCA_COMPONENTS_3D)

    explained = ", ".join(f"{ratio:.1%}" for ratio in analysis.explained)
    print(f"[OK] {len(players)} bản ghi, {result['club'].nunique()} CLB | "
          f"K={analysis.optimal_k}, Silhouette={trials['silhouette'].max():.4f} | PCA: {explained}")
    print(profiles[["player_count", "dominant_position", "minutes_mean"]].round(1).to_string())
    return result


if __name__ == "__main__":
    sys.exit(0 if main() is not None else 1)

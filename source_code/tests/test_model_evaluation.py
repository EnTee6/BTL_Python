import unittest

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

from analysis.clustering import find_optimal_k, prepare_clustering_features
from analysis.valuation import (
    NUMERIC_FEATURES,
    POSITION,
    make_pipeline,
    split_for_evaluation,
    train_and_evaluate,
)


class ValuationTests(unittest.TestCase):
    def test_holdout_and_cross_validation_keep_player_groups_together(self):
        groups = pd.Series([f"player {i}" for i in range(16) for _ in range(2)])
        train, test, folds = split_for_evaluation(groups)
        training_names = groups.iloc[train]
        self.assertTrue(set(training_names).isdisjoint(groups.iloc[test]))
        for fit, validation in folds:
            self.assertTrue(set(training_names.iloc[fit]).isdisjoint(training_names.iloc[validation]))

    def test_holdout_changes_do_not_affect_model_selection_or_importance(self):
        rng = np.random.default_rng(12)
        X = pd.DataFrame(rng.normal(size=(20, len(NUMERIC_FEATURES))), columns=NUMERIC_FEATURES)
        X[POSITION] = ["FW", "DF"] * 10
        y = pd.Series(np.arange(20) * 1e6 + 5e6)
        groups = pd.Series([f"player {i}" for i in range(20)])
        _, test, _ = split_for_evaluation(groups)

        before, original_importance = train_and_evaluate(X, y, groups)
        X.loc[test, NUMERIC_FEATURES] = 1e6
        X.loc[test, POSITION] = "GK"
        y.loc[test] += 1e8
        after, new_importance = train_and_evaluate(X, y, groups)
        cv_columns = ["model", *[col for col in before if col.startswith("cv_")]]
        pd.testing.assert_frame_equal(before[cv_columns], after[cv_columns])
        pd.testing.assert_frame_equal(original_importance, new_importance)
        self.assertFalse(before["holdout_MAE"].equals(after["holdout_MAE"]))

    def test_pipeline_imputes_and_encodes_from_training_fold(self):
        X = pd.DataFrame(np.nan, index=range(4), columns=NUMERIC_FEATURES)
        X["age"] = [20, 24, np.nan, 100]
        X[POSITION] = ["FW", "FW", "DF", "GK"]
        pipeline = make_pipeline(Ridge()).fit(X.iloc[:3], [1, 2, 3])
        preprocess = pipeline["preprocess"]
        numeric = preprocess.named_transformers_["numeric"]
        self.assertEqual(numeric["impute"].statistics_[0], 22)
        self.assertEqual(numeric["scale"].mean_[0], 22)
        self.assertNotIn("GK", preprocess.named_transformers_["position"].categories_[0])
        self.assertTrue(np.isfinite(pipeline.predict(X.iloc[3:])).all())


class ClusteringTests(unittest.TestCase):
    def test_progression_is_measured_per_90_minutes(self):
        rows = pd.DataFrame({
            "standard_minutes": [90, 180, 180],
            "standard_progressive_passes": [10, 20, 40],
        })
        features = prepare_clustering_features(rows)
        self.assertEqual(features["standard_progressive_passes_per90"].tolist(), [10, 10, 20])

    def test_k_is_bounded_by_the_number_of_distinct_vectors(self):
        scaled = np.array([[0, 0], [0, 0], [1, 1], [1, 1]])
        trials, labels = find_optimal_k(scaled)
        self.assertEqual(trials["k"].tolist(), [2])
        self.assertEqual(len(np.unique(labels)), 2)


if __name__ == "__main__":
    unittest.main()

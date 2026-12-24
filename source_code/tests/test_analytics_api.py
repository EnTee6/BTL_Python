import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd

import run
from analysis.valuation import split_for_evaluation
from api.app import app
from database.db_manager import DatabaseManager

OUTPUT = Path(__file__).resolve().parents[1] / "output"


class AnalyticsAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with DatabaseManager() as db:
            cls.players = db.get_all_players(normalized=True)
        cls.client = app.test_client()

    def post_analysis(self, action, players=None, **kwargs):
        return self.client.post(
            f"/api/analysis/{action}", json={"players": self.players if players is None else players, **kwargs},
        )

    def test_imported_team_statistics_match_sample_std_and_lower_is_better(self):
        players = [
            {"player_name": "One", "club": "A", "goals": 0, "standard_cards_yellow": 3},
            {"player_name": "Two", "club": "A", "goals": 2, "standard_cards_yellow": 5},
            {"player_name": "Three", "club": "B", "goals": 1, "standard_cards_yellow": 1},
        ]
        reply = self.post_analysis("teams", players)
        self.assertEqual(reply.status_code, 200)
        payload = reply.get_json()
        self.assertEqual(payload["rows"][0]["metrics"]["standard_goals"]["std"], 1.41)
        honors = {item["statistic"]: item["bestTeam"] for item in payload["bestPerStat"]}
        self.assertEqual(honors["standard_cards_yellow"], "B")

    def test_team_statistics_match_pipeline_tables(self):
        reply = self.post_analysis("teams")
        self.assertEqual(reply.status_code, 200)
        result = reply.get_json()
        expected = pd.read_csv(OUTPUT / "best_teams_per_stat.csv").set_index("statistic")
        actual = {row["statistic"]: (row["bestTeam"], row["bestValue"]) for row in result["bestPerStat"]}
        self.assertEqual(actual, {
            key: (row["best_team"], row["best_value"]) for key, row in expected.iterrows()
        })
        teams = pd.read_csv(OUTPUT / "team_statistics.csv").set_index("club")
        self.assertEqual({row["club"] for row in result["rows"]}, set(teams.index))
        for team in result["rows"]:
            row = teams.loc[team["club"]]
            self.assertEqual(team["playerCount"], row["num_players"])
            for metric, values in team["metrics"].items():
                for stat in ("mean", "median", "std"):
                    self.assertAlmostEqual(values[stat], row[f"{metric}_{stat}"])

    def test_valuation_matches_pipeline_metrics(self):
        reply = self.post_analysis("valuation")
        self.assertEqual(reply.status_code, 200)
        result = reply.get_json()
        expected = pd.read_csv(OUTPUT / "model_comparison.csv")
        self.assertEqual(result["mode"], "trained")
        self.assertEqual(result["holdoutRows"], 6)
        self.assertEqual(len(result["predictions"]), len(self.players))
        self.assertEqual([m["model"] for m in result["modelComparison"]], expected["model"].tolist())
        for metric, row in zip(result["modelComparison"], expected.to_dict("records")):
            self.assertAlmostEqual(metric["cvMae"], row["cv_MAE_mean"], places=4)
            self.assertAlmostEqual(metric["mae"], row["holdout_MAE"], places=4)
            self.assertAlmostEqual(metric["rmse"], row["holdout_RMSE"], places=4)
            self.assertAlmostEqual(metric["r2"], row["holdout_R2"])

    def test_valuation_requires_ten_distinct_players_and_split_is_order_independent(self):
        players = [
            {"player_name": f"Player {i}", "club": "A", "etv_numeric": (i + 1) * 1e6}
            for i in range(10)
        ]
        records = players[:9] + [{**players[0], "club": "B"}]
        self.assertEqual(self.post_analysis("valuation", records).get_json()["mode"], "reference")
        self.assertEqual(self.post_analysis("valuation", players).get_json()["mode"], "trained")

        groups = pd.Series([r["player_name"] for r in records + players[9:]])
        reversed_groups = groups.iloc[::-1]
        _, test, _ = split_for_evaluation(groups)
        _, reversed_test, _ = split_for_evaluation(reversed_groups)
        self.assertEqual(set(groups.iloc[test]), set(reversed_groups.iloc[reversed_test]))

    def test_clustering_matches_pipeline_and_can_select_k(self):
        reply = self.post_analysis("clustering")
        self.assertEqual(reply.status_code, 200)
        data = reply.get_json()
        expected = pd.read_csv(OUTPUT / "player_clusters.csv")
        self.assertEqual(data["optimalK"], data["activeK"])
        self.assertEqual([row["cluster"] for row in data["points"]], expected["cluster"].tolist())
        for point, row in zip(data["points"], expected.to_dict("records")):
            self.assertEqual((point["playerName"], point["club"]), (row["player_name"], row["club"]))
            for axis in ("pc1", "pc2", "pc3"):
                self.assertAlmostEqual(point[axis], row[axis], places=7)

        imported = [
            {"player_name": f"Player {i}", "club": "A", "standard_minutes": 360,
             "standard_goals": i, "standard_assists": i % 3}
            for i in range(8)
        ]
        custom = self.post_analysis("clustering", imported, k=3)
        self.assertEqual(custom.status_code, 200)
        subset = custom.get_json()
        self.assertEqual(subset["activeK"], 3)
        self.assertEqual({row["cluster"] for row in subset["points"]}, {0, 1, 2})
        self.assertEqual(subset["usedFeatures"], ["standard_goals_per90", "standard_assists_per90"])

    def test_invalid_payload_and_insufficient_dataset(self):
        self.assertEqual(self.post_analysis("teams", [{}]).status_code, 400)
        self.assertEqual(self.post_analysis("clustering", [], k=True).status_code, 400)
        self.assertFalse(self.post_analysis("clustering", []).get_json()["ready"])
        self.assertEqual(self.post_analysis("teams", []).get_json(), {"rows": [], "bestPerStat": []})
        bad = self.client.post("/api/analysis/simulation", json={"position": "FW", "age": "x"})
        self.assertEqual(bad.status_code, 400)

    def test_reference_prediction_matches_the_simulator(self):
        player = {"id": "123", "player_name": "One", "club": "A", "position": "DF", "age": 25}
        valuation = self.post_analysis("valuation", [player]).get_json()
        simulator = self.client.post("/api/analysis/simulation", json={
            "position": "DF", "age": 25, "minutesPct": 50, "goalsPer90": 0, "assistsPer90": 0,
            "shotsPer90": 0, "plusMinusPer90": 0, "crosses": 0,
        }).get_json()
        self.assertEqual(valuation["predictions"][0]["id"], "123")
        self.assertEqual(valuation["predictions"][0]["estimatedEtv"], simulator["estimatedEtv"])


class PipelineFailureTests(unittest.TestCase):
    def test_failed_stage_leaves_published_outputs_intact(self):
        with tempfile.TemporaryDirectory() as work:
            output = Path(work)
            old = output / "team_statistics.csv"
            old.write_text("old data", encoding="utf-8")

            def run_stage(command, description, env):
                (Path(env["EPL_OUTPUT_DIR"]) / old.name).write_text("staged data", encoding="utf-8")
                return command[1] != "analysis/valuation.py"

            with patch.object(run, "OUTPUT_DIR", work), patch.object(run, "run_step", side_effect=run_stage) as step:
                self.assertEqual(run.main(["--skip-scrape"]), 1)
            self.assertEqual(step.call_count, 2)
            self.assertEqual(old.read_text(encoding="utf-8"), "old data")
            self.assertEqual(list(output.iterdir()), [old])


if __name__ == "__main__":
    unittest.main()

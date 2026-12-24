import csv
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from database.db_manager import DatabaseManager
from import_season import SOURCE_DIR, STAT_COLUMNS, read_fbref, read_valuations
from utils.data_cleaning import export_normalized_json


class ImportSeasonTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.database = self.root / "test.db"

    def test_archived_dataset_can_be_imported_twice(self):
        players = read_fbref(SOURCE_DIR / "data" / "fbref_PL_2024-25.csv")
        valuations = read_valuations(SOURCE_DIR / "data" / "footballtransfers_etv_2024-25.csv", players)

        for _ in range(2):
            with DatabaseManager(self.database) as db:
                db.insert_player_stats(list(players.values()), STAT_COLUMNS)
                db.insert_transfer_values_batch(valuations)
                rows = db.get_all_players(normalized=True)
                summary = db.get_dataset_summary()
            self.assertEqual(summary["total_clubs"], 20)
            self.assertEqual(summary["total_players"], len(players))
            self.assertEqual(summary["valid_etv_count"], len(valuations))
            self.assertGreaterEqual(len(valuations), 10)
            self.assertEqual(len({(r["player_name"], r["club"]) for r in rows}), len(rows))
            self.assertGreater(min(r["standard_minutes"] for r in rows), 90)
            clubs = {r["club"] for r in rows if r["player_name"] == "Marcus Rashford"}
            self.assertEqual(clubs, {"Aston Villa", "Manchester Utd"})

        python_json = self.root / "python.json"
        web_json = self.root / "web.json"
        export_normalized_json(rows, python_json)
        export_normalized_json(rows, web_json)
        self.assertEqual(python_json.read_bytes(), web_json.read_bytes())

    def test_legacy_rows_and_valuations_survive_failed_or_partial_updates(self):
        with closing(sqlite3.connect(self.database)) as conn, conn:
            conn.executescript("""
                CREATE TABLE player_stats (
                    id INTEGER PRIMARY KEY, player_name TEXT, club TEXT, detail TEXT
                );
                INSERT INTO player_stats VALUES (1, 'Test Player', 'Arsenal', 'existing');
                CREATE TABLE transfer_values (
                    id INTEGER PRIMARY KEY, player_name TEXT, club TEXT,
                    transfer_value TEXT, etv_currency TEXT, etv_numeric REAL, source_url TEXT
                );
                INSERT INTO transfer_values VALUES (1, 'Test Player', 'Arsenal', '2M', 'EUR',
                    2000000, 'https://www.footballtransfers.com/example');
            """)
        partial = {"player_name": "Test Player", "club": "Arsenal", "detail": "N/a"}
        with self.assertRaises(RuntimeError):
            with DatabaseManager(self.database) as db:
                db.insert_player_stats([{**partial, "detail": "unexpected"}], ["detail", "age"])
                raise RuntimeError("abort import")
        with DatabaseManager(self.database) as db:
            self.assertNotIn("age", db.get_column_names())
            db.insert_player_stats([partial], ["detail", "age"])
            db.insert_transfer_values_batch([{**partial, "etv_numeric": None}])
            result = db.get_all_players()[0]
            self.assertEqual(result["id"], 1)
            self.assertEqual(result["detail"], "existing")
            self.assertEqual(result["etv_numeric"], 2000000)

    def test_minutes_threshold_and_missing_club_validation(self):
        source = SOURCE_DIR / "data" / "fbref_PL_2024-25.csv"
        with source.open(encoding="utf-8-sig", newline="") as file:
            header, *rows = csv.reader(file)
        salah = next(row for row in rows if row[1] == "Mohamed Salah")
        sample = self.root / "sample.csv"

        def write_rows(data):
            with sample.open("w", encoding="utf-8", newline="") as file:
                csv.writer(file).writerows([header, *data])

        salah[9] = "90"
        write_rows(rows)
        self.assertNotIn(("mohamed salah", "liverpool"), read_fbref(sample))
        salah[9] = "91"
        write_rows(rows)
        self.assertIn(("mohamed salah", "liverpool"), read_fbref(sample))
        write_rows(row for row in rows if row[4] != "Arsenal")
        with self.assertRaisesRegex(ValueError, "Missing EPL clubs.*Arsenal"):
            read_fbref(sample)


if __name__ == "__main__":
    unittest.main()

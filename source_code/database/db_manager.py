"""
db_manager.py - Quản lý cơ sở dữ liệu SQLite an toàn, chuẩn hoá schema
cho dự án phân tích cầu thủ EPL 2024-2025.
"""

from __future__ import annotations

import os
import re
import sqlite3
import sys
from typing import Any, Dict, List, Optional, Sequence, Tuple

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import DB_PATH
from utils.data_cleaning import COLUMN_ALIASES, MISSING_TOKENS, normalize_player_record

ALLOWED_TABLES = {"player_stats", "transfer_values"}
SAFE_COL_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _validate_identifier(name: str) -> str:
    if not SAFE_COL_RE.match(name):
        raise ValueError(f"Invalid SQL identifier: {name!r}")
    return name


class DatabaseManager:
    """Quản lý kết nối và thao tác tham số hoá với SQLite database."""

    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or DB_PATH
        os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
        self.conn: Optional[sqlite3.Connection] = None

    def connect(self) -> sqlite3.Connection:
        self.conn = sqlite3.connect(self.db_path)
        self.conn.row_factory = sqlite3.Row
        return self.conn

    def close(self) -> None:
        if self.conn:
            self.conn.close()
            self.conn = None

    def __enter__(self) -> "DatabaseManager":
        self.connect()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        try:
            if exc_type is None:
                self.conn.commit()
            else:
                self.conn.rollback()
        finally:
            self.close()

    # ================================================================
    # Table creation & safe batch inserts
    # ================================================================

    def _begin_write(self) -> None:
        if not self.conn.in_transaction:
            self.conn.execute("BEGIN IMMEDIATE")

    def create_player_stats_table(self, columns: Sequence[str]) -> None:
        self._begin_write()
        self.conn.execute(
            """CREATE TABLE IF NOT EXISTS player_stats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_name TEXT NOT NULL,
                club TEXT NOT NULL
            )"""
        )
        existing = set(self.get_column_names("player_stats"))
        for raw_col in columns:
            col = _validate_identifier(COLUMN_ALIASES.get(raw_col, raw_col))
            if col not in existing:
                self.conn.execute(f'ALTER TABLE player_stats ADD COLUMN "{col}" TEXT')
                existing.add(col)
        self.conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS player_stats_identity "
            "ON player_stats (player_name COLLATE NOCASE, club COLLATE NOCASE)"
        )

    def insert_player_stats(
        self, data_rows: Sequence[Dict[str, Any]], columns: Sequence[str]
    ) -> int:
        self.create_player_stats_table(columns)
        metrics = list(dict.fromkeys(
            _validate_identifier(COLUMN_ALIASES.get(col, col)) for col in columns
        ))
        metrics = [col for col in metrics if col not in {"id", "player_name", "club"}]
        canonical_cols = ["player_name", "club", *metrics]
        placeholders = ", ".join("?" for _ in canonical_cols)
        quoted_cols = ", ".join(f'"{col}"' for col in canonical_cols)
        updates = ", ".join(
            f'"{col}" = COALESCE(excluded."{col}", player_stats."{col}")' for col in metrics
        )
        on_conflict = f"DO UPDATE SET {updates}" if updates else "DO NOTHING"
        payload = []
        for row in data_rows:
            mapped = {COLUMN_ALIASES.get(key, key): value for key, value in row.items()}
            payload.append(tuple(self._stat_value(mapped.get(col)) for col in canonical_cols))

        self.conn.executemany(
            f"INSERT INTO player_stats ({quoted_cols}) VALUES ({placeholders}) "
            f"ON CONFLICT(player_name COLLATE NOCASE, club COLLATE NOCASE) {on_conflict}",
            payload,
        )
        return len(payload)

    @staticmethod
    def _stat_value(value: Any) -> Optional[str]:
        if value is None:
            return None
        text = str(value).strip()
        return None if text.lower() in MISSING_TOKENS else text

    def create_transfer_values_table(self) -> None:
        self._begin_write()
        self.conn.execute(
            """
            CREATE TABLE IF NOT EXISTS transfer_values (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_name TEXT NOT NULL,
                club TEXT NOT NULL,
                transfer_value TEXT DEFAULT 'N/a',
                etv_currency TEXT DEFAULT 'EUR',
                etv_numeric REAL,
                source_url TEXT,
                valuation_date TEXT
            )
            """
        )
        if "valuation_date" not in self.get_column_names("transfer_values"):
            self.conn.execute("ALTER TABLE transfer_values ADD COLUMN valuation_date TEXT")
        self.conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS transfer_values_identity "
            "ON transfer_values (player_name COLLATE NOCASE, club COLLATE NOCASE)"
        )

    def insert_transfer_value(
        self,
        player_name: str,
        club: str,
        transfer_value: str,
        etv_numeric: Optional[float] = None,
        source_url: Optional[str] = None,
    ) -> None:
        self.insert_transfer_values_batch([{
            "player_name": player_name,
            "club": club,
            "transfer_value": transfer_value,
            "etv_numeric": etv_numeric,
            "source_url": source_url,
        }])

    def insert_transfer_values_batch(self, data_rows: Sequence[Dict[str, Any]]) -> int:
        self.create_transfer_values_table()
        payload = [
            (
                row["player_name"],
                row.get("club") or row.get("team"),
                row.get("transfer_value", "N/a"),
                row["etv_numeric"],
                row.get("source_url"),
                row.get("valuation_date"),
            )
            for row in data_rows
            if row.get("etv_numeric") is not None and 0 < row["etv_numeric"] < float("inf")
        ]
        self.conn.executemany(
            """
            INSERT INTO transfer_values
               (player_name, club, transfer_value, etv_currency, etv_numeric, source_url, valuation_date)
            VALUES (?, ?, ?, 'EUR', ?, ?, ?)
            ON CONFLICT(player_name COLLATE NOCASE, club COLLATE NOCASE) DO UPDATE SET
                transfer_value = excluded.transfer_value,
                etv_currency = excluded.etv_currency,
                etv_numeric = excluded.etv_numeric,
                source_url = excluded.source_url,
                valuation_date = excluded.valuation_date
            WHERE transfer_values.etv_numeric IS NULL
               OR transfer_values.etv_numeric <= 0
               OR COALESCE(excluded.valuation_date, '') >= COALESCE(transfer_values.valuation_date, '')
            """,
            payload,
        )
        return len(payload)

    # ================================================================
    # Query helpers
    # ================================================================

    def _base_select_sql(self) -> str:
        valuation_date = (
            "tv.valuation_date" if "valuation_date" in self.get_column_names("transfer_values") else "NULL"
        )
        return f"""
            SELECT ps.*, tv.transfer_value, tv.etv_currency, tv.etv_numeric, tv.source_url,
                   {valuation_date} AS valuation_date
            FROM player_stats ps
            LEFT JOIN transfer_values tv
              ON ps.player_name = tv.player_name COLLATE NOCASE
             AND ps.club = tv.club COLLATE NOCASE
        """

    def get_player_by_name(self, name: str, normalized: bool = False) -> List[Dict[str, Any]]:
        assert self.conn is not None
        cursor = self.conn.execute(
            f"{self._base_select_sql()} WHERE ps.player_name LIKE ? ORDER BY ps.player_name",
            (f"%{name}%",),
        )
        rows = [dict(row) for row in cursor.fetchall()]
        return [normalize_player_record(r) for r in rows] if normalized else rows

    def get_players_by_club(self, club: str, normalized: bool = False) -> List[Dict[str, Any]]:
        assert self.conn is not None
        cursor = self.conn.execute(
            f"{self._base_select_sql()} WHERE ps.club LIKE ? ORDER BY ps.player_name",
            (f"%{club}%",),
        )
        rows = [dict(row) for row in cursor.fetchall()]
        return [normalize_player_record(r) for r in rows] if normalized else rows

    def get_all_players(self, normalized: bool = False) -> List[Dict[str, Any]]:
        assert self.conn is not None
        cursor = self.conn.execute(f"{self._base_select_sql()} ORDER BY ps.id")
        rows = [dict(row) for row in cursor.fetchall()]
        return [normalize_player_record(r) for r in rows] if normalized else rows

    def get_all_teams(self) -> List[str]:
        assert self.conn is not None
        cursor = self.conn.execute("SELECT DISTINCT club FROM player_stats ORDER BY club")
        return [row["club"] for row in cursor.fetchall()]

    def get_player_names_and_teams(self) -> List[Tuple[str, str]]:
        assert self.conn is not None
        cursor = self.conn.execute("SELECT player_name, club FROM player_stats")
        return [(row["player_name"], row["club"]) for row in cursor.fetchall()]

    def get_column_names(self, table: str = "player_stats") -> List[str]:
        assert self.conn is not None
        if table not in ALLOWED_TABLES:
            raise ValueError(f"Unsupported table name: {table!r}")
        cursor = self.conn.execute(f"PRAGMA table_info({table})")
        return [row[1] for row in cursor.fetchall()]

    def get_dataset_summary(self) -> Dict[str, Any]:
        players = self.get_all_players(normalized=True)
        teams = self.get_all_teams()
        valid_etv = sum(1 for p in players if p.get("etv_numeric") is not None)
        return {
            "total_players": len(players),
            "total_clubs": len(teams),
            "clubs": teams,
            "valid_etv_count": valid_etv,
            "missing_etv_count": len(players) - valid_etv,
            "column_count": len(self.get_column_names("player_stats")),
        }


if __name__ == "__main__":
    with DatabaseManager() as db:
        print(f"Database path: {db.db_path}")
        print("Summary:", db.get_dataset_summary())

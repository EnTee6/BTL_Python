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
from utils.data_cleaning import COLUMN_ALIASES, normalize_player_record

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
        self.close()

    # ================================================================
    # Table creation & safe batch inserts
    # ================================================================

    def create_player_stats_table(self, columns: Sequence[str]) -> None:
        assert self.conn is not None
        self.conn.execute("DROP TABLE IF EXISTS player_stats")

        col_defs = [
            "id INTEGER PRIMARY KEY AUTOINCREMENT",
            "player_name TEXT NOT NULL",
            "club TEXT NOT NULL",
        ]
        seen = {"id", "player_name", "club"}

        for raw_col in columns:
            col = COLUMN_ALIASES.get(raw_col, raw_col)
            if col in seen:
                continue
            _validate_identifier(col)
            seen.add(col)
            col_defs.append(f'"{col}" TEXT')

        create_sql = f"CREATE TABLE player_stats ({', '.join(col_defs)})"
        self.conn.execute(create_sql)
        self.conn.commit()

    def insert_player_stats(
        self, data_rows: Sequence[Dict[str, Any]], columns: Sequence[str]
    ) -> int:
        assert self.conn is not None
        if not data_rows:
            return 0

        try:
            self.conn.execute("SELECT 1 FROM player_stats LIMIT 1")
        except sqlite3.OperationalError:
            self.create_player_stats_table(columns)

        canonical_cols = ["player_name", "club"]
        seen = set(canonical_cols)
        for raw_col in columns:
            col = COLUMN_ALIASES.get(raw_col, raw_col)
            if col not in seen and col != "id":
                _validate_identifier(col)
                seen.add(col)
                canonical_cols.append(col)

        placeholders = ", ".join(["?"] * len(canonical_cols))
        quoted_cols = ", ".join([f'"{c}"' for c in canonical_cols])
        insert_sql = f"INSERT INTO player_stats ({quoted_cols}) VALUES ({placeholders})"

        payload = []
        for row in data_rows:
            mapped = {COLUMN_ALIASES.get(k, k): v for k, v in row.items()}
            values = []
            for col in canonical_cols:
                val = mapped.get(col)
                if val is None or str(val).strip() in ("", "--"):
                    values.append("N/a")
                else:
                    values.append(str(val).strip())
            payload.append(tuple(values))

        self.conn.executemany(insert_sql, payload)
        self.conn.commit()
        return len(payload)

    def create_transfer_values_table(self) -> None:
        assert self.conn is not None
        self.conn.execute("DROP TABLE IF EXISTS transfer_values")
        self.conn.execute(
            """
            CREATE TABLE transfer_values (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_name TEXT NOT NULL,
                club TEXT NOT NULL,
                transfer_value TEXT DEFAULT 'N/a',
                etv_currency TEXT DEFAULT 'EUR',
                etv_numeric REAL,
                source_url TEXT
            )
            """
        )
        self.conn.commit()

    def insert_transfer_value(
        self,
        player_name: str,
        club: str,
        transfer_value: str,
        etv_numeric: Optional[float] = None,
        source_url: Optional[str] = None,
    ) -> None:
        assert self.conn is not None
        self.conn.execute(
            """
            INSERT INTO transfer_values
               (player_name, club, transfer_value, etv_currency, etv_numeric, source_url)
            VALUES (?, ?, ?, 'EUR', ?, ?)
            """,
            (player_name, club, transfer_value, etv_numeric, source_url),
        )
        self.conn.commit()

    def insert_transfer_values_batch(self, data_rows: Sequence[Dict[str, Any]]) -> int:
        assert self.conn is not None
        payload = [
            (
                row.get("player_name", ""),
                row.get("club") or row.get("team") or "",
                row.get("transfer_value", "N/a"),
                row.get("etv_numeric"),
                row.get("source_url"),
            )
            for row in data_rows
        ]
        self.conn.executemany(
            """
            INSERT INTO transfer_values
               (player_name, club, transfer_value, etv_currency, etv_numeric, source_url)
            VALUES (?, ?, ?, 'EUR', ?, ?)
            """,
            payload,
        )
        self.conn.commit()
        return len(payload)

    # ================================================================
    # Query helpers
    # ================================================================

    def _base_select_sql(self) -> str:
        return """
            SELECT ps.*, tv.transfer_value, tv.etv_numeric, tv.source_url
            FROM player_stats ps
            LEFT JOIN transfer_values tv
              ON LOWER(ps.player_name) = LOWER(tv.player_name)
             AND LOWER(ps.club) = LOWER(tv.club)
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

"""Load the archived 2024/25 FBref player stats and dated FootballTransfers ETV."""

import argparse
import csv
import math
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

from config import DB_PATH, EPL_TEAMS_2024_25, MIN_MINUTES_PLAYED, OUTPUT_DIR
from database.db_manager import DatabaseManager
from utils.data_cleaning import export_normalized_json

SOURCE_DIR = Path(__file__).resolve().parent
WEB_DATASET = SOURCE_DIR.parent / "src" / "data" / "initialDataset.json"
# FBref repeats labels such as Gls in its per-90 section, so use column positions.
FBREF_HEADER = (
    "Rk Player Nation Pos Squad Age Born MP Starts Min 90s Gls Ast G+A G-PK PK PKatt "
    "CrdY CrdR xG npxG xAG npxG+xAG PrgC PrgP PrgR Gls Ast G+A G-PK G+A-PK xG xAG "
    "xG+xAG npxG npxG+xAG"
).split()
STAT_COLUMNS = (
    "player_name nationality position club age birth_year standard_games standard_games_starts "
    "standard_minutes standard_minutes_90s standard_goals standard_assists standard_goals_assists "
    "standard_goals_pens standard_pens_made standard_pens_att standard_cards_yellow "
    "standard_cards_red standard_xg standard_npxg standard_xg_assist standard_npxg_xg_assist "
    "standard_progressive_carries standard_progressive_passes standard_progressive_passes_received "
    "standard_goals_per90 standard_assists_per90 standard_goals_assists_per90 "
    "standard_goals_pens_per90 standard_goals_assists_pens_per90 standard_xg_per90 "
    "standard_xg_assist_per90 standard_xg_xg_assist_per90 standard_npxg_per90 "
    "standard_npxg_xg_assist_per90"
).split()


def read_fbref(path):
    players = {}
    clubs = {name for name, _ in EPL_TEAMS_2024_25.values()}
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source)
        if next(rows, None) != FBREF_HEADER:
            raise ValueError("Unexpected FBref CSV header")
        for line, row in enumerate(rows, start=2):
            if len(row) != len(FBREF_HEADER):
                raise ValueError(f"Invalid FBref row at line {line}")
            player = dict(zip(STAT_COLUMNS, (value.strip() for value in row[1:])))
            minutes = int(player["standard_minutes"].replace(",", ""))
            if minutes <= MIN_MINUTES_PLAYED:
                continue
            name, club = player["player_name"], player["club"]
            key = (name.casefold(), club.casefold())
            if not name or club not in clubs or key in players:
                raise ValueError(f"Invalid or duplicate FBref player at line {line}: {name}, {club}")
            players[key] = player

    missing = clubs - {player["club"] for player in players.values()}
    if missing:
        raise ValueError(f"Missing EPL clubs after the minutes filter: {', '.join(sorted(missing))}")
    return players


def read_valuations(path, players):
    required_columns = {"player_name", "club", "etv_numeric", "valuation_date", "source_url"}
    results = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if not required_columns <= set(rows.fieldnames or ()):
            raise ValueError("Missing FootballTransfers CSV columns")
        for line, row in enumerate(rows, start=2):
            key = (row["player_name"].strip().casefold(), row["club"].strip().casefold())
            if key not in players or key in results:
                raise ValueError(f"Unknown or duplicate FootballTransfers player at line {line}")
            etv = float(row["etv_numeric"])
            published = date.fromisoformat(row["valuation_date"])
            url = row["source_url"].strip()
            parsed = urlparse(url)
            if (
                not math.isfinite(etv) or etv <= 0
                or parsed.scheme != "https"
                or parsed.hostname not in {"footballtransfers.com", "www.footballtransfers.com"}
                or not date(2024, 8, 1) <= published <= date(2025, 6, 30)
            ):
                raise ValueError(f"Invalid FootballTransfers value, date or source at line {line}")
            player = players[key]
            results[key] = {
                "player_name": player["player_name"],
                "club": player["club"],
                "etv_numeric": etv,
                "transfer_value": f"€{etv:,.0f}",
                "valuation_date": published.isoformat(),
                "source_url": url,
            }
    return list(results.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fbref", type=Path, default=SOURCE_DIR / "data" / "fbref_PL_2024-25.csv")
    parser.add_argument(
        "--valuations", type=Path, default=SOURCE_DIR / "data" / "footballtransfers_etv_2024-25.csv",
        help="Dated FootballTransfers ETV CSV",
    )
    parser.add_argument("--database", type=Path, default=Path(DB_PATH))
    parser.add_argument("--output", type=Path, default=Path(OUTPUT_DIR) / "normalized_players.json")
    parser.add_argument("--web-output", type=Path, default=WEB_DATASET)
    args = parser.parse_args()
    try:
        players = read_fbref(args.fbref)
        valuations = read_valuations(args.valuations, players)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))

    with DatabaseManager(args.database) as db:
        db.insert_player_stats(list(players.values()), STAT_COLUMNS)
        db.insert_transfer_values_batch(valuations)
        rows = db.get_all_players()
    for path in (args.output, args.web_output):
        export_normalized_json(rows, path)
    print(f"Imported {len(players)} player-club records and {len(valuations)} FootballTransfers labels")
    print(f"Exported {len(rows)} SQLite records to {args.output} and {args.web_output}")


if __name__ == "__main__":
    main()

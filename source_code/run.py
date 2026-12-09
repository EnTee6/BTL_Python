"""
run.py - Bộ điều phối pipeline phân tích dữ liệu EPL 2024-2025 đã refactor.
Hỗ trợ cờ --skip-scrape và --export-json để đồng bộ trực tiếp với Web App.
"""

from __future__ import annotations

import argparse
import logging
import os
import subprocess
import sys

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from config import OUTPUT_DIR
from database.db_manager import DatabaseManager
from utils.data_cleaning import export_normalized_json

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


def run_step(cmd: list[str], description: str) -> bool:
    logger.info("Running: %s", description)
    try:
        subprocess.run(cmd, check=True)
        return True
    except (subprocess.CalledProcessError, OSError) as exc:
        logger.error("Step failed (%s): %s", description, exc)
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="EPL 2024-2025 Data Pipeline")
    parser.add_argument("--skip-scrape", action="store_true", help="Bỏ qua bước cào web, chỉ chạy phân tích")
    parser.add_argument(
        "--export-json",
        type=str,
        default=os.path.join(OUTPUT_DIR, "normalized_players.json"),
        help="Đường dẫn xuất JSON đã chuẩn hoá cho Web App",
    )
    args = parser.parse_args()

    os.makedirs("database", exist_ok=True)
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    if not args.skip_scrape:
        run_step([sys.executable, "scraper/fbref_scraper.py"], "Scrape FBRef player statistics")
        run_step([sys.executable, "scraper/transfer_scraper.py"], "Scrape FootballTransfers market values")

    run_step([sys.executable, "analysis/statistics.py"], "Per-club descriptive statistics")
    run_step([sys.executable, "analysis/valuation.py"], "Player valuation modeling")
    run_step([sys.executable, "analysis/clustering.py"], "K-Means clustering & PCA")

    with DatabaseManager() as db:
        rows = db.get_all_players(normalized=False)
        out = export_normalized_json(rows, args.export_json)
        logger.info("Exported normalized dataset (%d players) -> %s", len(rows), out)

    return 0


if __name__ == "__main__":
    sys.exit(main())

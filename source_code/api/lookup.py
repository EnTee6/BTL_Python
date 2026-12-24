"""
lookup.py - CLI tra cứu dữ liệu cầu thủ qua Flask API (đã đồng bộ schema chuẩn).

Cú pháp:
    python api/lookup.py --name "Mohamed Salah" --export
    python api/lookup.py --club "Liverpool"
    python api/lookup.py --name "Salah" --club "Liverpool"
"""

from __future__ import annotations

import argparse
import csv
import os
import sys

import requests
from tabulate import tabulate

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import FLASK_HOST, FLASK_PORT, OUTPUT_DIR

API_BASE_URL = f"http://{FLASK_HOST}:{FLASK_PORT}/api"

PRIORITY_COLS = [
    "player_name",
    "club",
    "position",
    "age",
    "nationality",
    "standard_games",
    "standard_games_starts",
    "standard_minutes",
    "standard_goals",
    "standard_assists",
    "standard_goals_assists",
    "shooting_shots_on_target",
    "transfer_value",
]


def query_api(endpoint: str, params: dict):
    url = f"{API_BASE_URL}/{endpoint}"
    try:
        resp = requests.get(url, params=params, timeout=10)
        data = resp.json()
        if resp.status_code == 200:
            return data.get("data", [])
        if resp.status_code == 404:
            print(f"[WARN] {data.get('message', 'Không tìm thấy kết quả')}")
            return []
        print(f"[ERROR] Lỗi API: {data.get('error', 'Unknown error')}", file=sys.stderr)
        return None
    except requests.ConnectionError:
        print(f"[ERROR] Không thể kết nối API tại {API_BASE_URL}. Hãy chạy: python api/app.py", file=sys.stderr)
        return None
    except requests.RequestException as exc:
        print(f"[ERROR] Lỗi request: {exc}", file=sys.stderr)
        return None


def display_table(data: list[dict], title: str = "") -> None:
    if not data:
        print("Không có dữ liệu để hiển thị.")
        return

    if title:
        print(f"\n{'=' * 80}\n{title}\n{'=' * 80}")

    available_cols = [col for col in PRIORITY_COLS if col in data[0]] or list(data[0].keys())[:12]
    table_data = [[row.get(col) if row.get(col) is not None else "N/a" for col in available_cols] for row in data]
    headers = [col.replace("standard_", "").replace("shooting_", "").replace("_", " ").title() for col in available_cols]

    print(tabulate(table_data, headers=headers, tablefmt="grid", maxcolwidths=20))
    print(f"\nTổng: {len(data)} cầu thủ ({len(available_cols)} cột chính)")


def save_to_csv(data: list[dict], filename: str) -> str | None:
    if not data:
        return None

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    safe_filename = filename.replace(" ", "_").replace("/", "_").replace("\\", "_")
    filepath = os.path.join(OUTPUT_DIR, f"{safe_filename}.csv")

    all_keys = set()
    for row in data:
        all_keys.update(row.keys())

    priority = ["player_name", "club", "position", "age", "nationality"]
    sorted_keys = [k for k in priority if k in all_keys] + sorted(k for k in all_keys if k not in priority)

    with open(filepath, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=sorted_keys, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(data)

    print(f"[OK] Đã lưu CSV: {filepath}")
    return filepath


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Tra cứu dữ liệu cầu thủ EPL 2024-2025")
    parser.add_argument("--name", type=str, default=None, help="Tên cầu thủ cần tra cứu")
    parser.add_argument("--club", type=str, default=None, help="Tên câu lạc bộ cần tra cứu")
    parser.add_argument("--export", action="store_true", help="Xuất kết quả ra file CSV trong output/")
    args = parser.parse_args(argv)
    params = {key: value.strip() for key, value in (("name", args.name), ("club", args.club))
              if value and value.strip()}
    if not params:
        parser.error("Phải cung cấp ít nhất 1 tham số: --name hoặc --club")

    data = query_api("players", params)
    if data is None:
        return 1
    if data:
        label = " / ".join(params.values())
        display_table(data, f"Kết quả tra cứu: {label}")
        if args.export:
            save_to_csv(data, "_".join(params.values()))
    return 0


if __name__ == "__main__":
    sys.exit(main())

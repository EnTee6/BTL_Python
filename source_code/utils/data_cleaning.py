"""
data_cleaning.py - Single Source of Truth for EPL 2024-2025 schema normalization,
numeric parsing, nationality cleanup, and feature extraction.
"""

from __future__ import annotations

import json
import math
import os
import re
import tempfile
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

# Canonical column aliases to reconcile legacy scraper/CLI keys with DB columns
COLUMN_ALIASES: Dict[str, str] = {
    "team": "club",
    "squad": "club",
    "player": "player_name",
    "matches_played": "standard_games",
    "standard_matches_played": "standard_games",
    "standard_starts": "standard_games_starts",
    "minutes_played": "standard_minutes",
    "goals": "standard_goals",
    "assists": "standard_assists",
    "goals_assists": "standard_goals_assists",
    "goals_no_penalty": "standard_goals_pens",
    "penalties": "standard_pens_made",
    "penalties_attempted": "standard_pens_att",
    "shots_on_target": "shooting_shots_on_target",
}

NON_FEATURE_COLUMNS = {
    "id",
    "player_name",
    "club",
    "position",
    "primary_position",
    "nationality",
    "transfer_value",
    "etv_currency",
    "etv_numeric",
    "source_url",
    "valuation_date",
    "birth_year",
    "standard_matches",
    "shooting_matches",
    "playing_time_matches",
    "misc_matches",
    "keeper_matches",
}

MISSING_TOKENS = {"", "n/a", "na", "none", "null", "--", "-"}


def parse_numeric(value: Any) -> Optional[float]:
    """Convert raw scraped string (e.g. '3,371', '+1.20', 'N/a') to float or None."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if not math.isfinite(float(value)):
            return None
        return float(value)

    text = str(value).strip()
    if text.lower() in MISSING_TOKENS:
        return None

    cleaned = text.replace(",", "").replace("+", "").replace("%", "").strip()
    try:
        parsed = float(cleaned)
        return parsed if math.isfinite(parsed) else None
    except ValueError:
        return None


def parse_age(value: Any) -> Optional[int]:
    """Parse age string such as '32' or '32-145' (years-days) into integer years."""
    if value is None:
        return None
    text = str(value).strip()
    if text.lower() in MISSING_TOKENS:
        return None
    match = re.match(r"^(\d+)", text)
    return int(match.group(1)) if match else None


def clean_nationality(value: Any) -> str:
    """Normalize FBRef nationality strings like 'egEGY' or 'nlNED' into 'EGY' / 'NED'."""
    if value is None:
        return "N/a"
    text = str(value).strip()
    if text.lower() in MISSING_TOKENS:
        return "N/a"
    match = re.search(r"([A-Z]{3})$", text)
    if match:
        return match.group(1)
    return text.upper()


def extract_primary_position(position: Any) -> str:
    """Return primary position token (e.g. 'FW,MF' -> 'FW')."""
    if position is None:
        return "N/a"
    text = str(position).strip()
    if text.lower() in MISSING_TOKENS:
        return "N/a"
    return text.split(",")[0].strip().upper()


def normalize_player_record(raw_row: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize column names, types, nationality, and numeric metrics for one player."""
    normalized: Dict[str, Any] = {}

    for raw_key, val in raw_row.items():
        key = COLUMN_ALIASES.get(raw_key, raw_key)
        if key in normalized and (val is None or str(val).strip().lower() in MISSING_TOKENS):
            continue
        normalized[key] = val

    normalized["player_name"] = str(normalized.get("player_name", "")).strip()
    normalized["club"] = str(normalized.get("club", "Unknown")).strip()
    normalized["nationality"] = clean_nationality(normalized.get("nationality"))
    normalized["position"] = str(normalized.get("position") or "N/a").strip()
    normalized["primary_position"] = extract_primary_position(normalized["position"])
    normalized["age"] = parse_age(normalized.get("age"))

    for key, val in list(normalized.items()):
        if key in NON_FEATURE_COLUMNS or key == "age":
            continue
        normalized[key] = parse_numeric(val)

    normalized["etv_numeric"] = parse_numeric(normalized.get("etv_numeric"))
    tv = normalized.get("transfer_value")
    if tv is None or str(tv).strip().lower() in MISSING_TOKENS:
        normalized["transfer_value"] = None
    else:
        normalized["transfer_value"] = str(tv).strip()

    return normalized


def build_clean_dataframe(
    rows: Sequence[Dict[str, Any]],
    include_age: bool = True,
    min_valid_ratio: float = 0.2,
    exclude_extra: Optional[Iterable[str]] = None,
):
    """Build a normalized pandas DataFrame and return (df, numeric_feature_cols)."""
    import pandas as pd

    normalized_rows = [normalize_player_record(r) for r in rows]
    df = pd.DataFrame(normalized_rows)
    if df.empty:
        return df, []

    exclude = set(NON_FEATURE_COLUMNS)
    if not include_age:
        exclude.add("age")
    if exclude_extra:
        exclude.update(exclude_extra)

    numeric_cols: List[str] = []
    for col in df.columns:
        if col in exclude:
            continue
        series = pd.to_numeric(df[col], errors="coerce")
        if series.notna().mean() >= min_valid_ratio:
            df[col] = series
            numeric_cols.append(col)

    return df, numeric_cols


def export_normalized_json(rows: Sequence[Dict[str, Any]], output_path: str) -> str:
    """Export normalized player records to JSON for downstream analytics and Web UI."""
    directory = os.path.dirname(os.path.abspath(output_path))
    os.makedirs(directory, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as temp:
        temp_path = temp.name
    try:
        with open(temp_path, "w", encoding="utf-8", newline="\n") as out:
            out.write("[\n")
            for index, row in enumerate(rows):
                if index:
                    out.write(",\n")
                out.write("  ")
                json.dump(normalize_player_record(row), out, ensure_ascii=False, allow_nan=False)
            out.write("\n]\n")
        os.replace(temp_path, output_path)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
    return output_path

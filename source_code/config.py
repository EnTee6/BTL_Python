"""
config.py - Cấu hình tập trung cho dự án phân tích cầu thủ EPL 2024-2025
"""

import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# ============================================================
# Đường dẫn
# ============================================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.getenv("EPL_DB_PATH", os.path.join(BASE_DIR, "database", "premier_league.db"))
OUTPUT_DIR = os.getenv("EPL_OUTPUT_DIR", os.path.join(BASE_DIR, "output"))

# ============================================================
# FBRef Configuration
# ============================================================
FBREF_BASE_URL = "https://fbref.com"
FBREF_SEASON = os.getenv("EPL_SEASON", "2024-2025")
FBREF_COMP_ID = "9"  # Premier League
FBREF_COMP_URL = (
    f"{FBREF_BASE_URL}/en/comps/{FBREF_COMP_ID}/{FBREF_SEASON}/{FBREF_SEASON}-Premier-League-Stats"
)

FBREF_STAT_TABLES = [
    "stats_standard",
    "stats_shooting",
    "stats_passing",
    "stats_passing_types",
    "stats_gca",
    "stats_defense",
    "stats_possession",
    "stats_playing_time",
    "stats_misc",
    "stats_keeper",
    "stats_keeper_adv",
]

EPL_TEAMS_2024_25 = {
    "18bb7c10": ("Arsenal", "Arsenal"),
    "8602292d": ("Aston Villa", "Aston-Villa"),
    "4ba7cbea": ("Bournemouth", "Bournemouth"),
    "cd051869": ("Brentford", "Brentford"),
    "d07537b9": ("Brighton", "Brighton-and-Hove-Albion"),
    "cff3d9bb": ("Chelsea", "Chelsea"),
    "47c64c55": ("Crystal Palace", "Crystal-Palace"),
    "d3fd31cc": ("Everton", "Everton"),
    "fd962109": ("Fulham", "Fulham"),
    "b74092de": ("Ipswich Town", "Ipswich-Town"),
    "a2d435b3": ("Leicester City", "Leicester-City"),
    "822bd0ba": ("Liverpool", "Liverpool"),
    "b8fd03ef": ("Manchester City", "Manchester-City"),
    "19538871": ("Manchester Utd", "Manchester-United"),
    "b2b47a98": ("Newcastle Utd", "Newcastle-United"),
    "e4a775cb": ("Nott'ham Forest", "Nottingham-Forest"),
    "33c895d4": ("Southampton", "Southampton"),
    "361ca564": ("Tottenham", "Tottenham-Hotspur"),
    "7c21e445": ("West Ham", "West-Ham-United"),
    "8cec06e1": ("Wolves", "Wolverhampton-Wanderers"),
}


def get_team_url(team_id: str, team_slug: str) -> str:
    """Tạo URL trang thống kê của đội từ team_id và slug."""
    return f"{FBREF_BASE_URL}/en/squads/{team_id}/{FBREF_SEASON}/{team_slug}-Stats"


# ============================================================
# Scraping Configuration
# ============================================================
REQUEST_DELAY_MIN = float(os.getenv("REQUEST_DELAY_MIN", "5"))
REQUEST_DELAY_MAX = float(os.getenv("REQUEST_DELAY_MAX", "10"))

REQUEST_HEADERS = {
    "User-Agent": os.getenv(
        "SCRAPER_USER_AGENT",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
    "Connection": "keep-alive",
}

MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
RETRY_DELAY = int(os.getenv("RETRY_DELAY", "30"))
MIN_MINUTES_PLAYED = int(os.getenv("MIN_MINUTES_PLAYED", "90"))

# ============================================================
# Football Transfers Configuration
# ============================================================
FT_BASE_URL = "https://www.footballtransfers.com"
FT_PLAYER_URL = f"{FT_BASE_URL}/us/players"
FT_REQUEST_DELAY_MIN = float(os.getenv("FT_REQUEST_DELAY_MIN", "2"))
FT_REQUEST_DELAY_MAX = float(os.getenv("FT_REQUEST_DELAY_MAX", "4"))

# ============================================================
# Flask API Configuration
# ============================================================
FLASK_HOST = os.getenv("FLASK_HOST", "127.0.0.1")
FLASK_PORT = int(os.getenv("FLASK_PORT", "5000"))
FLASK_DEBUG = os.getenv("FLASK_DEBUG", "false").lower() == "true"

# ============================================================
# Analysis Configuration
# ============================================================
KMEANS_K_RANGE = range(2, 16)
PCA_COMPONENTS_2D = 2
PCA_COMPONENTS_3D = 3
RANDOM_STATE = 42

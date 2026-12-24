import os
import sys
import re
import time
import random
import json
import pickle
from collections import defaultdict
from bs4 import BeautifulSoup
from selenium import webdriver
from selenium.common.exceptions import WebDriverException
from selenium.webdriver.chrome.options import Options

# Thêm thư mục gốc vào path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (
    BASE_DIR, EPL_TEAMS_2024_25, FBREF_BASE_URL, FBREF_COMP_ID, FBREF_SEASON,
    MIN_MINUTES_PLAYED, REQUEST_HEADERS,
)
from database.db_manager import DatabaseManager

COOKIES_PATH = os.path.join(BASE_DIR, "output", "fbref_cookies.pkl")

# Mapping data-stat từ FBRef sang tên cột chuẩn (canonical schema)
COLUMN_MAPPING = {
    'player': 'player_name',
    'team': 'club',
    'squad': 'club',
    'nationality': 'nationality',
    'position': 'position',
    'age': 'age',
    'games': 'standard_games',
    'games_starts': 'standard_games_starts',
    'minutes': 'standard_minutes',
    'goals': 'standard_goals',
    'assists': 'standard_assists',
    'goals_assists': 'standard_goals_assists',
    'goals_pens': 'standard_goals_pens',
    'pens_made': 'standard_pens_made',
    'pens_att': 'standard_pens_att',
    'shots': 'shooting_shots',
    'shots_on_target': 'shooting_shots_on_target',
}

FINAL_COLUMNS = [
    'player_name', 'club', 'nationality', 'position', 'age',
    'standard_games', 'standard_games_starts', 'standard_minutes',
    'standard_goals', 'standard_assists', 'standard_goals_assists',
    'standard_goals_pens', 'standard_pens_made', 'standard_pens_att',
    'shooting_shots', 'shooting_shots_on_target'
]

class FBRefScraper:
    def __init__(self):
        self.driver = None
        self.players_data = defaultdict(dict)

    def _init_driver(self):
        from dotenv import load_dotenv
        load_dotenv()
        is_headless = os.getenv('HEADLESS_MODE', 'false').lower() == 'true'
        use_undetected = os.getenv('USE_UNDETECTED_CHROMEDRIVER', 'true').lower() == 'true'
        
        def _apply_common_options(options):
            options.add_argument("--window-size=1920,1080")
            if is_headless:
                options.add_argument("--headless=new")
            options.add_argument(f"user-agent={REQUEST_HEADERS['User-Agent']}")
            options.add_experimental_option("excludeSwitches", ["enable-automation"])
            options.add_experimental_option('useAutomationExtension', False)

        if use_undetected:
            try:
                import undetected_chromedriver as uc
            except ImportError as exc:
                print(f"  [WARNING] Không thể import undetected-chromedriver ({exc}). Fallback sang Selenium.")
                use_undetected = False
            else:
                try:
                    options = uc.ChromeOptions()
                    _apply_common_options(options)
                    self.driver = uc.Chrome(options=options, use_subprocess=True)
                except (WebDriverException, RuntimeError, OSError) as exc:
                    print(f"  [WARNING] Không thể khởi tạo undetected-chromedriver ({exc}). Fallback sang Selenium.")
                    use_undetected = False

        if not use_undetected:
            options = Options()
            _apply_common_options(options)
            self.driver = webdriver.Chrome(options=options)
        
        try:
            from selenium_stealth import stealth
            stealth(self.driver,
                languages=["en-US", "en"],
                vendor="Google Inc.",
                platform="Win32",
                webgl_vendor="Intel Inc.",
                renderer="Intel Iris OpenGL Engine",
                fix_hairline=True,
            )
        except ImportError:
            print("  [WARNING] Chưa cài selenium-stealth, Cloudflare có thể chặn click CAPTCHA.")

        self.driver.execute_cdp_cmd("Page.addScriptToEvaluateOnNewDocument", {
            "source": """
            Object.defineProperty(navigator, 'webdriver', {
              get: () => undefined
            })
            """
        })
        self.driver.set_page_load_timeout(60)

    def _load_cookies(self):
        if os.path.exists(COOKIES_PATH):
            try:
                with open(COOKIES_PATH, "rb") as f:
                    cookies = pickle.load(f)
                for cookie in cookies:
                    try:
                        self.driver.add_cookie(cookie)
                    except: pass
            except: pass

    def _save_cookies(self):
        os.makedirs(os.path.dirname(COOKIES_PATH), exist_ok=True)
        try:
            with open(COOKIES_PATH, "wb") as f:
                pickle.dump(self.driver.get_cookies(), f)
        except: pass

    def get_page(self, url):
        """Fetch page using settings from .env (requests or selenium)"""
        from dotenv import load_dotenv
        import os
        import requests
        
        load_dotenv()
        use_selenium = os.getenv('USE_SELENIUM', 'false').lower() == 'true'
        max_retries = int(os.getenv('MAX_RETRIES', 3))
        backoff = int(os.getenv('RETRY_BACKOFF_FACTOR', 2))
        
        user_agents = os.getenv('USER_AGENT_POOL', '').split(',')
        if not user_agents or not user_agents[0]:
            user_agents = [REQUEST_HEADERS['User-Agent']]
            
        print(f"  [GET] {url} (Selenium: {use_selenium})")
        
        for attempt in range(max_retries):
            # CẤU HÌNH NON-SELENIUM (PURE REQUESTS)
            if not use_selenium:
                ua = random.choice(user_agents)
                print(f"  [Attempt {attempt+1}/{max_retries}] Fetching via requests with UA: {ua[:30]}...")
                headers = {'User-Agent': ua.strip()}
                try:
                    r = requests.get(url, headers=headers, timeout=15)
                    if r.status_code == 200 and "stats_standard" in r.text or "table" in r.text.lower():
                        return r.text
                    print(f"  [WARN] Request returned {r.status_code}. Retry...")
                except Exception as e:
                    print(f"  [ERROR] Request failed: {e}")
            
            # CẤU HÌNH SELENIUM
            else:
                if not self.driver:
                    self._init_driver()
                
                print(f"  [Attempt {attempt+1}/{max_retries}] Fetching via Selenium...")
                self.driver.get(url)
                self._load_cookies()
                self.driver.get(url)
                
                # Chờ người dùng giải CAPTCHA thủ công
                start_wait = time.time()
                success = False
                while time.time() - start_wait < 90:
                    html = self.driver.page_source
                    if "Verify you are human" in html or "challenge-platform" in html or "Just a moment" in html:
                        elapsed = int(time.time() - start_wait)
                        print(f"\r  [!] Cloudflare chặn. Vui lòng tự CLICK vào ô vuông trên Chrome... ({elapsed}s)", end="", flush=True)
                        time.sleep(3)
                    elif "stats_standard" in html or "stats_shooting" in html or "table" in html.lower():
                        print(f"\n  [OK] Đã truy cập thành công ({int(time.time()-start_wait)}s)")
                        self._save_cookies()
                        return html
                    else:
                        time.sleep(2)
                
                if not success:
                    print("\n  [WARN] Selenium failed to load data properly or Captcha timeout. Retry...")

            time.sleep(backoff * (attempt + 1) + random.uniform(2, 5))
            
        print("  [FATAL] Bỏ cuộc. Không thể lấy dữ liệu vì bị chặn hoàn toàn.")
        return ""

    def extract_table(self, html, table_id):
        soup = BeautifulSoup(html, "lxml")
        table = soup.find("table", {"id": table_id})
        if not table:
            print(f"  [WARN] Khong tim thay bang {table_id}")
            return
            
        tbody = table.find("tbody")
        if not tbody:
            return
        rows = tbody.find_all("tr")
        count = 0
        
        for row in rows:
            classes = row.get("class", [])
            if any(c in classes for c in ["thead", "spacer", "partial_table"]):
                continue
                
            player_cell = row.find(["th", "td"], {"data-stat": "player"})
            if not player_cell: continue
            
            player_name = player_cell.get_text(strip=True)
            if not player_name or player_name == "Player": continue

            club_cell = row.find(["td", "th"], attrs={"data-stat": ["team", "squad"]})
            if not club_cell:
                continue
            club = club_cell.get_text(strip=True)
            player = self.players_data[(player_name, club)]
            player.update(player_name=player_name, club=club)

            for cell in row.find_all(["th", "td"]):
                stat_name = cell.get("data-stat", "")
                val = cell.get_text(strip=True)
                
                # Ánh xạ cột
                if stat_name in COLUMN_MAPPING:
                    target_col = COLUMN_MAPPING[stat_name]
                    if table_id == "stats_shooting" and not target_col.startswith("shooting_"):
                        continue
                    if not val:
                        continue
                    if target_col == 'standard_minutes' and val != "N/a":
                        val = val.replace(",", "")
                    player[target_col] = val
            count += 1
            
        print(f"  [OK] Rut trich {count} cau thu tu bang {table_id}")

    def scrape_all(self):
        season_url = f"{FBREF_BASE_URL}/en/comps/{FBREF_COMP_ID}/{FBREF_SEASON}"
        season_slug = f"{FBREF_SEASON}-Premier-League-Stats"
        self.players_data.clear()
        try:
            standard = self.get_page(f"{season_url}/stats/{season_slug}")
            if standard:
                self.extract_table(standard, "stats_standard")

            players = [
                player for player in self.players_data.values()
                if player.get("standard_minutes", "").isdigit()
                and int(player["standard_minutes"]) > MIN_MINUTES_PLAYED
            ]
            expected_clubs = {name for name, _ in EPL_TEAMS_2024_25.values()}
            actual_clubs = {player["club"] for player in players}
            if actual_clubs != expected_clubs:
                missing = ", ".join(sorted(expected_clubs - actual_clubs))
                unexpected = ", ".join(sorted(actual_clubs - expected_clubs))
                raise RuntimeError(f"Incomplete FBref data. Missing clubs: {missing}. Unexpected: {unexpected}.")

            time.sleep(random.uniform(5, 8))
            shooting = self.get_page(f"{season_url}/shooting/{season_slug}")
            if shooting:
                self.extract_table(shooting, "stats_shooting")

            with DatabaseManager() as db:
                count = db.insert_player_stats(players, FINAL_COLUMNS)
            print(f"Imported {count} player-club records from FBref")
        finally:
            if self.driver:
                self.driver.quit()


if __name__ == "__main__":
    FBRefScraper().scrape_all()

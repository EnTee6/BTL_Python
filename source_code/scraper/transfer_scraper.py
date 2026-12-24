"""
transfer_scraper.py - Thu thập giá chuyển nhượng cầu thủ từ footballtransfers.com
Mùa 2024-2025

Phương pháp:
1. Với mỗi cầu thủ từ database, tạo URL slug từ tên
2. Truy cập trang profile trên footballtransfers.com
3. Lấy ETV (Estimated Transfer Value) 
4. Nếu không tìm thấy → N/a
5. Lưu vào bảng transfer_values trong SQLite

Xử lý anti-bot:
- Random delay 2-4s giữa các request
- User-Agent header hợp lệ
- Retry khi gặp lỗi mạng
"""

import math
import os
import sys
import re
import time
import random
import unicodedata

import requests
from bs4 import BeautifulSoup, Comment, Tag

# Thêm thư mục gốc vào path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (
    FT_PLAYER_URL,
    FT_REQUEST_DELAY_MIN, FT_REQUEST_DELAY_MAX,
    REQUEST_HEADERS, MAX_RETRIES
)
from database.db_manager import DatabaseManager


def normalize_name(name):
    """
    Chuẩn hóa tên cầu thủ: bỏ dấu, chuyển thường, thay space bằng dấu gạch.
    Ví dụ: 'Mohamed Salah' -> 'mohamed-salah'
           'Trent Alexander-Arnold' -> 'trent-alexander-arnold'
    """
    # Bỏ dấu tiếng nước ngoài (é -> e, ü -> u, etc.)
    normalized = unicodedata.normalize("NFKD", name)
    normalized = "".join(c for c in normalized if not unicodedata.combining(c))

    # Chuyển thường, bỏ ký tự đặc biệt
    normalized = normalized.lower().strip()
    normalized = re.sub(r"[^a-z0-9\s-]", "", normalized)
    normalized = re.sub(r"[\s]+", "-", normalized)
    normalized = re.sub(r"-+", "-", normalized)
    normalized = normalized.strip("-")

    return normalized


def parse_etv(etv_text):
    """
    Parse giá trị ETV từ text sang số.
    Ví dụ: '€48.2M' -> 48200000.0
           '€500K' -> 500000.0
           '€1.5B' -> 1500000000.0
    """
    if not etv_text or etv_text == "N/a":
        return None

    # Bỏ ký tự tiền tệ
    text = etv_text.replace("€", "").replace("$", "").replace("£", "").strip()

    scales = {"B": 1_000_000_000, "M": 1_000_000, "K": 1_000}
    try:
        suffix = text[-1:].upper()
        if suffix in scales:
            return float(text[:-1].strip().replace(",", ".")) * scales[suffix]
        return float(text.replace(",", ""))
    except (ValueError, TypeError):
        return None


ETV_LABEL = r"(?:ETV|Current\s+ETV|Estimated\s+Transfer\s+Value(?:\s*\(ETV\))?)"
EURO_AMOUNT = r"€\s*(?:\d+(?:[.,]\d+)?\s*[KMB]|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)"
ETV_TEXT = re.compile(r"\b(?:ETV|Estimated Transfer Value)\b", re.IGNORECASE)
LABEL_ONLY = re.compile(rf"{ETV_LABEL}\s*:?", re.IGNORECASE)
LABEL_WITH_AMOUNT = re.compile(rf"{ETV_LABEL}\s*:?\s*({EURO_AMOUNT})", re.IGNORECASE)
MISSING_ETV = r"(?:N\s*/\s*A|not\s+available)"
LABEL_WITH_MISSING_ETV = re.compile(rf"{ETV_LABEL}\s*:?\s*{MISSING_ETV}", re.IGNORECASE)
MISSING_ETV_ONLY = re.compile(MISSING_ETV, re.IGNORECASE)
AMOUNT_ONLY = re.compile(EURO_AMOUNT, re.IGNORECASE)
RANGE_SEPARATOR = re.compile(r"^(?:[–—−-]|to\b)", re.IGNORECASE)
OTHER_VALUE_LABEL = re.compile(r"\b(?:ETV Range|(?:transfer|loan) fee)\b", re.IGNORECASE)

CONTENT_BOUNDARIES = {"[document]", "body", "main", "section", "article", "header", "dl"}
LABEL_FIRST_WRAPPERS = {None, "abbr", "b", "dt", "em", "i", "small", "span", "strong"}
OTHER_SECTIONS = {"transfer history", "transfer news", "similar players", "team-mates", "teammates", "latest news"}


def _node_text(node):
    if isinstance(node, Comment):
        return ""
    return node.get_text(" ", strip=True) if isinstance(node, Tag) else str(node).strip()


def _adjacent_content(node, *, before, within_label_block=False, stop_at=None):
    """Find the neighboring content, climbing through wrappers only while the side is empty."""
    while node is not None and node is not stop_at and node.name not in CONTENT_BOUNDARIES:
        if within_label_block and node.name not in LABEL_FIRST_WRAPPERS:
            break
        siblings = node.previous_siblings if before else node.next_siblings
        for sibling in siblings:
            text = _node_text(sibling)
            if text:
                return sibling, text
        node = node.parent
    return None, ""


def _nearby_etv_amount(label, *, before):
    # A label-first amount belongs in the same block or definition-list entry.
    node, text = _adjacent_content(label, before=before, within_label_block=not before)
    if not AMOUNT_ONLY.fullmatch(text):
        return None

    _, outer_text = _adjacent_content(node, before=before)
    if RANGE_SEPARATOR.match(outer_text) or (before and OTHER_VALUE_LABEL.search(outer_text)):
        return None
    return text


def extract_profile_etv(html):
    """Identify one current ETV amount attached to the profile's ETV label."""
    soup = BeautifulSoup(html, "html.parser")
    for node in soup.find_all(["script", "style", "template", "noscript", "nav", "footer", "aside", "table"]):
        if node.parent is not None:
            node.decompose()

    values = {}
    profile_heading = soup.find("h1")
    nodes = profile_heading.next_elements if profile_heading else soup.descendants
    for node in nodes:
        if isinstance(node, Tag):
            if (
                node.name in {"h2", "h3"}
                and _node_text(node).rstrip(":").casefold() in OTHER_SECTIONS
            ):
                break
            continue
        if isinstance(node, Comment) or not ETV_TEXT.search(node):
            continue

        text = str(node).strip()
        if LABEL_WITH_MISSING_ETV.fullmatch(text):
            return None

        inline = LABEL_WITH_AMOUNT.fullmatch(text)
        if inline:
            amounts = [inline[1]]
        elif LABEL_ONLY.fullmatch(text):
            following_node, following = _adjacent_content(node, before=False, within_label_block=True)
            if not (
                MISSING_ETV_ONLY.fullmatch(following)
                or AMOUNT_ONLY.fullmatch(following)
                or RANGE_SEPARATOR.match(following)
                or OTHER_VALUE_LABEL.search(following)
            ):
                previous, amount = _adjacent_content(node, before=True)
                if previous is not None and AMOUNT_ONLY.fullmatch(amount):
                    # Look past the label's explanation without leaving the preceding price's scope.
                    start = following_node if following_node is not None else node
                    _, following = _adjacent_content(start, before=False, stop_at=previous.parent)
            if MISSING_ETV_ONLY.fullmatch(following):
                return None
            # FootballTransfers' profile header puts the amount just before the ETV label.
            amounts = [_nearby_etv_amount(node, before=direction) for direction in (True, False)]
        else:
            continue

        for amount in amounts:
            if amount is None:
                continue
            value = parse_etv(amount)
            if value is not None and math.isfinite(value) and value > 0:
                values.setdefault(value, amount)

    if len(values) == 1:
        value, amount = next(iter(values.items()))
        return amount, value
    return None


class TransferScraper:
    """Thu thập giá chuyển nhượng từ footballtransfers.com"""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update(REQUEST_HEADERS)
        self.results = []

    def _random_delay(self):
        """Chờ ngẫu nhiên."""
        delay = random.uniform(FT_REQUEST_DELAY_MIN, FT_REQUEST_DELAY_MAX)
        print(f"  ⏳ Chờ {delay:.1f}s...")
        time.sleep(delay)

    def _get_page(self, url, retry_count=0):
        """Lấy nội dung trang web."""
        try:
            resp = self.session.get(url, timeout=15)
            if resp.status_code == 200:
                return resp.text
            elif resp.status_code == 404:
                return None  # Cầu thủ không tồn tại
            elif resp.status_code == 429:
                # Rate limited
                wait = 30 * (retry_count + 1)
                print(f"  ⚠️ Rate limited. Chờ {wait}s...")
                time.sleep(wait)
                if retry_count < MAX_RETRIES:
                    return self._get_page(url, retry_count + 1)
            else:
                print(f"  ❌ HTTP {resp.status_code}: {url}")
                if retry_count < MAX_RETRIES:
                    time.sleep(10)
                    return self._get_page(url, retry_count + 1)
        except requests.RequestException as e:
            print(f"  ❌ Lỗi request: {e}")
            if retry_count < MAX_RETRIES:
                time.sleep(10)
                return self._get_page(url, retry_count + 1)
        return None

    def _search_player(self, player_name):
        """
        Tìm kiếm cầu thủ trên footballtransfers.com.
        Trả về URL profile nếu tìm thấy, None nếu không.
        """
        # Phương pháp 1: Tạo URL trực tiếp từ slug
        slug = normalize_name(player_name)
        direct_url = f"{FT_PLAYER_URL}/{slug}"
        html = self._get_page(direct_url)
        if html:
            return direct_url, html

        # Phương pháp 2: Thử các biến thể slug
        # Đôi khi tên đầy đủ vs tên viết tắt khác nhau
        name_parts = player_name.split()
        if len(name_parts) >= 2:
            # Thử chỉ dùng tên + họ (bỏ tên đệm)
            short_name = f"{name_parts[0]}-{name_parts[-1]}"
            alt_url = f"{FT_PLAYER_URL}/{normalize_name(short_name)}"
            self._random_delay()
            html = self._get_page(alt_url)
            if html:
                return alt_url, html

        # Phương pháp 3: Dùng Google Search (fallback)
        # Có thể cân nhắc thêm sau

        return None, None

    def scrape_player_etv(self, player_name, club):
        """
        Thu thập ETV của 1 cầu thủ.
        
        Returns: dict với keys: player_name, club, transfer_value, etv_numeric, source_url
        """
        print(f"  🔍 Tìm {player_name} ({club})...", end=" ")

        url, html = self._search_player(player_name)

        if not html:
            print("❌ Không tìm thấy")
            return {
                "player_name": player_name,
                "club": club,
                "transfer_value": "N/a",
                "etv_numeric": None,
                "source_url": "N/a",
            }

        etv = extract_profile_etv(html)
        if etv is None:
            print("⚠️ Không tìm thấy giá trị ETV hợp lệ")
            etv_text, etv_numeric = "N/a", None
        else:
            etv_text, etv_numeric = etv
            print(f"✅ {etv_text}")

        return {
            "player_name": player_name,
            "club": club,
            "transfer_value": etv_text,
            "etv_numeric": etv_numeric,
            "source_url": url or "N/a",
        }

    def scrape_all_from_database(self):
        """
        Thu thập ETV cho tất cả cầu thủ trong database song song bằng ThreadPool.
        """
        import concurrent.futures
        from sys import stdout

        print("=" * 70)
        print("💰 BẮT ĐẦU THU THẬP GIÁ CHUYỂN NHƯỢNG")
        print("=" * 70)

        with DatabaseManager() as db:
            players = db.get_player_names_and_teams()
            print(f"📋 Tổng cầu thủ cần tìm: {len(players)}")

        self.results.clear()
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
            futures = [executor.submit(self.scrape_player_etv, name, club) for name, club in players]
            for completed, future in enumerate(concurrent.futures.as_completed(futures), start=1):
                self.results.append(future.result())
                stdout.write(f"\r  [Progress] {completed}/{len(players)} players")
                stdout.flush()

        with DatabaseManager() as db:
            found = db.insert_transfer_values_batch(self.results)
        if not found:
            raise RuntimeError("FootballTransfers returned no usable ETV values.")

        not_found = len(self.results) - found
        print(f"\nFootballTransfers values found: {found}/{len(players)} (missing: {not_found})")


def main():
    """Chạy transfer scraper."""
    scraper = TransferScraper()
    scraper.scrape_all_from_database()


if __name__ == "__main__":
    main()

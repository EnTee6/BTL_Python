import unittest
from unittest.mock import patch

from scraper.transfer_scraper import TransferScraper, extract_profile_etv


PROFILE_URL = "https://www.footballtransfers.com/us/players/sample-forward"

PROFILE = """
<html><head><script>const lastFee = '€55M';</script></head><body>
  <nav><span>€90M</span><span>ETV</span></nav>
  <main>
    <h1>Sample Forward</h1>
    <header>
      <div class="valuation">
        <div><span>€</span><strong>32.5</strong><span>M</span></div>
        <div><span>ETV</span><div>About the valuation model</div></div>
        <small>Last update: 05/01/25</small>
      </div>
      <dl><dt>ETV Range</dt><dd>€29M – €36M</dd></dl>
    </header>
    <h2>Transfer History</h2>
    <p>Transfer fee €55M</p>
    <h2>Similar Players</h2>
    <table><tr><th>ETV</th><td>€47M</td></tr></table>
  </main>
</body></html>
"""


class ProfileETVTests(unittest.TestCase):
    def test_profile_card_uses_the_amount_before_the_etv_label(self):
        display, value = extract_profile_etv(PROFILE)
        self.assertEqual(value, 32_500_000)
        self.assertEqual("".join(display.split()), "€32.5M")

    def test_label_first_layout_accepts_a_single_euro_amount(self):
        html = """
        <section><h1>Sample Forward</h1>
          <dl><dt>Current ETV</dt><dd><span>€</span>&nbsp;<strong>420,000</strong></dd></dl>
          <div><span>ETV Range</span><span>€380K – €460K</span></div>
        </section>
        """
        self.assertEqual(extract_profile_etv(html)[1], 420_000)

    def test_inline_current_etv_accepts_a_decimal_comma(self):
        self.assertEqual(extract_profile_etv("<p>Current ETV: €2,5M</p>")[1], 2_500_000)

    def test_unrelated_amounts_and_ranges_do_not_supply_etv(self):
        for html in (
            "<p>Transfer Fee</p><strong>€55M</strong>",
            "<p>ETV Range</p><strong>€29M – €36M</strong>",
            "<p>ETV</p><strong>€29M – €36M</strong>",
            "<p>ETV</p><strong>€29M</strong><span>–</span><strong>€36M</strong>",
            "<p>Current ETV: £32M</p>",
            "<p>Current ETV: €0</p>",
            "<table><tr><th>ETV</th><td>€47M</td></tr></table>",
        ):
            with self.subTest(html=html):
                self.assertIsNone(extract_profile_etv(html))

    def test_unavailable_current_etv_does_not_use_adjacent_transfer_fee(self):
        html = """
        <section><h1>Sample Forward</h1>
          <div><span>Transfer Fee</span><strong>€55M</strong><span>ETV</span><span>N/a</span></div>
          <div><span>ETV Range</span><span>€29M – €36M</span></div>
        </section>
        """
        self.assertIsNone(extract_profile_etv(html))

    def test_empty_label_block_does_not_read_a_price_from_the_next_block(self):
        html = """
        <main><h1>Sample Forward</h1>
          <div><span>ETV</span></div>
          <div>€80M</div><div>Transfer fee</div>
        </main>
        """
        self.assertIsNone(extract_profile_etv(html))

    def test_explicit_missing_etv_takes_precedence_over_the_previous_amount(self):
        for label in (
            "<span>ETV</span><span>N/a</span>",
            "<span>Current ETV:</span><strong> N / A </strong>",
            "ETV: N/a",
        ):
            html = f"""
            <main><h1>Sample Forward</h1>
              <div class="previous-price"><strong>€80M</strong></div>
              <div class="valuation">{label}</div>
            </main>
            """
            with self.subTest(label=label):
                self.assertIsNone(extract_profile_etv(html))

    def test_label_first_amount_within_the_same_block_is_valid(self):
        html = "<div><span><b>Current ETV</b></span><strong>€32M</strong></div>"
        self.assertEqual(extract_profile_etv(html), ("€32M", 32_000_000))

    def test_missing_etv_in_a_sibling_block_rejects_the_previous_price(self):
        html = """
        <main><h1>Sample Forward</h1>
          <div class="transfer-fee"><strong>€80M</strong></div>
          <div class="valuation">
            <div><span>ETV</span></div>
            <div><span>N/a</span></div>
          </div>
        </main>
        """
        self.assertIsNone(extract_profile_etv(html))

    def test_etv_with_an_explanation_and_missing_value_rejects_the_previous_price(self):
        for valuation in (
            "<div><span>ETV</span><div>About the valuation model</div></div><div><span>N/a</span></div>",
            '<div><span>ETV</span><span role="tooltip">About the valuation model</span><span>N/a</span></div>',
        ):
            with self.subTest(valuation=valuation):
                html = f"""
                <main><h1>Sample Forward</h1>
                  <div class="transfer-fee"><strong>€80M</strong></div>
                  <div class="valuation">{valuation}</div>
                </main>
                """
                self.assertIsNone(extract_profile_etv(html))

    def test_missing_value_outside_the_etv_card_does_not_hide_its_price(self):
        html = """
        <main><h1>Sample Forward</h1>
          <div class="valuation">
            <div>€32M</div>
            <div><span>ETV</span><div>About the valuation model</div></div>
          </div>
          <div class="unrelated"><span>N/a</span></div>
        </main>
        """
        self.assertEqual(extract_profile_etv(html), ("€32M", 32_000_000))

    def test_conflicting_explicit_values_are_unavailable(self):
        html = "<p>Current ETV: €32M</p><p>Current ETV: €55M</p>"
        self.assertIsNone(extract_profile_etv(html))

    def test_ignores_etv_headings_in_later_sections_and_before_the_profile(self):
        html = """
        <h3>Current ETV: €90M</h3>
        <h1>Sample Forward</h1>
        <h3>Current ETV: €32M</h3>
        <h2>Similar Players</h2>
        <h3>Current ETV: €47M</h3>
        """
        self.assertEqual(extract_profile_etv(html), ("€32M", 32_000_000))

    def test_repeated_representations_of_the_same_etv_are_consistent(self):
        html = "<p>ETV: €32M</p><p>Current ETV: €32,000,000</p>"
        self.assertEqual(extract_profile_etv(html), ("€32M", 32_000_000))

    def test_scraper_returns_etv_only_from_the_identified_profile_value(self):
        scraper = TransferScraper()
        self.addCleanup(scraper.session.close)
        with patch.object(scraper, "_search_player", return_value=(PROFILE_URL, PROFILE)):
            result = scraper.scrape_player_etv("Sample Forward", "Sample Club")
        self.assertEqual(result["etv_numeric"], 32_500_000)
        self.assertEqual(result["source_url"], PROFILE_URL)

        with patch.object(scraper, "_search_player", return_value=(PROFILE_URL, "<p>Transfer fee €55M</p>")):
            result = scraper.scrape_player_etv("Sample Forward", "Sample Club")
        self.assertEqual(result["transfer_value"], "N/a")
        self.assertIsNone(result["etv_numeric"])

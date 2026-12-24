import io
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest.mock import patch

import requests

from api import lookup


class LookupTests(unittest.TestCase):
    def test_combines_filters_and_exports_only_that_result(self):
        result = [{"player_name": "Mohamed Salah", "club": "Liverpool"}]
        with patch.object(lookup, "query_api", return_value=result) as query, \
             patch.object(lookup, "save_to_csv") as save, redirect_stdout(io.StringIO()):
            self.assertEqual(lookup.main(["--name", "Salah", "--club", "Liverpool", "--export"]), 0)
        query.assert_called_once_with("players", {"name": "Salah", "club": "Liverpool"})
        save.assert_called_once_with(result, "Salah_Liverpool")

    def test_single_filters_still_work(self):
        for key, value in [("name", "Salah"), ("club", "Arsenal")]:
            with self.subTest(key=key), patch.object(lookup, "query_api", return_value=[]) as query:
                self.assertEqual(lookup.main(["--" + key, value]), 0)
                query.assert_called_once_with("players", {key: value})

    def test_empty_intersection_does_not_export(self):
        with patch.object(lookup.requests, "get") as http, patch.object(lookup, "save_to_csv") as save, \
             redirect_stdout(io.StringIO()) as output:
            http.return_value.status_code = 404
            http.return_value.json.return_value = {"count": 0, "data": [], "message": "No match"}
            self.assertEqual(lookup.main(["--name", "Salah", "--club", "Arsenal", "--export"]), 0)
        self.assertEqual(http.call_count, 1)
        self.assertIn("No match", output.getvalue())
        save.assert_not_called()

    def test_connection_error_and_server_error_return_failure(self):
        with redirect_stderr(io.StringIO()), patch.object(lookup.requests, "get", side_effect=requests.ConnectionError):
            self.assertNotEqual(lookup.main(["--club", "Liverpool"]), 0)
        with redirect_stderr(io.StringIO()), patch.object(lookup.requests, "get") as http:
            http.return_value.status_code = 500
            http.return_value.json.return_value = {"error": "server error"}
            self.assertNotEqual(lookup.main(["--club", "Liverpool"]), 0)
